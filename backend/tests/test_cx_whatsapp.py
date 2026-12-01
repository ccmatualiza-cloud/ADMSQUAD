"""Tests for the WhatsApp (Evolution API) send of the last Linx update."""
import json
import urllib.error
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException

from src.api.routers import cx
from src.infrastructure import evolution_whatsapp as ew
from src.infrastructure.evolution_whatsapp import (
    EvolutionConfig,
    EvolutionNotConfiguredError,
    EvolutionSendError,
    EvolutionWhatsAppService,
)

CONFIG = EvolutionConfig(base_url="https://evo.test/", api_key="k", instance="ccm suporte")


def _session(row: tuple | None) -> MagicMock:
    result = MagicMock()
    result.fetchone.return_value = row
    session = MagicMock()
    session.execute = AsyncMock(return_value=result)
    return session


ROW = ("CLIENTE X LTDA", "CLX", "ESS", "01/12/2026", "(11) 98765-4321", "https://dl.test/a.zip")


# -- number parsing ----------------------------------------------------------

@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("(11) 98765-4321", "5511987654321"),
        ("1132654321", "551132654321"),
        ("+55 11 98765-4321", "5511987654321"),
        ("005511987654321", "5511987654321"),
        ("12345", None),
        ("", None),
    ],
)
def test_normalize_number(raw: str, expected: str | None) -> None:
    assert ew.normalize_number(raw) == expected


def test_parse_numbers_splits_and_dedupes() -> None:
    raw = "11 98765-4321; 5511987654321 / 21 3333-4444, abc"
    assert ew.parse_numbers(raw) == ["5511987654321", "552133334444"]
    assert ew.parse_numbers(None) == []


# -- message -----------------------------------------------------------------

def test_message_matches_email_content() -> None:
    msg = cx.build_whatsapp_message("CLIENTE X", "ESS", "01/12/2026", " https://dl.test/a.zip ")
    assert "Atualização CLIENTE X Concluída" in msg
    assert "Pacote Essencial - Executado no dia - 01/12/2026" in msg
    assert msg.endswith("https://dl.test/a.zip")


def test_message_defaults_to_evolutivo() -> None:
    assert "Pacote Evolutivo" in cx.build_whatsapp_message("C", None, "01/12/2026", "l")


# -- service -----------------------------------------------------------------

@pytest.mark.asyncio
async def test_service_posts_v2_payload() -> None:
    service = EvolutionWhatsAppService(CONFIG)
    with patch.object(ew, "_post_json", return_value=201) as post:
        await service.send_text("5511987654321", "oi")
    url, key, payload = post.call_args.args
    assert url == "https://evo.test/message/sendText/ccm%20suporte"
    assert key == "k"
    assert payload == {"number": "5511987654321", "text": "oi"}
    json.dumps(payload)


@pytest.mark.asyncio
async def test_service_not_configured() -> None:
    service = EvolutionWhatsAppService(EvolutionConfig("", "", ""))
    with pytest.raises(EvolutionNotConfiguredError):
        await service.send_text("5511987654321", "oi")


@pytest.mark.asyncio
async def test_service_http_error_becomes_send_error() -> None:
    service = EvolutionWhatsAppService(CONFIG)
    err = urllib.error.HTTPError("u", 400, "bad", {}, None)  # type: ignore[arg-type]
    with patch.object(ew, "_post_json", side_effect=err), pytest.raises(EvolutionSendError):
        await service.send_text("5511987654321", "oi")


@pytest.mark.asyncio
async def test_service_network_error_becomes_send_error() -> None:
    service = EvolutionWhatsAppService(CONFIG)
    with (
        patch.object(ew, "_post_json", side_effect=urllib.error.URLError("down")),
        pytest.raises(EvolutionSendError),
    ):
        await service.send_text("5511987654321", "oi")


# -- endpoint ----------------------------------------------------------------

def _fake_service(side_effect: object = None) -> MagicMock:
    service = MagicMock()
    service.send_text = AsyncMock(side_effect=side_effect)
    return service


@pytest.mark.asyncio
async def test_endpoint_sends_link1_to_numberwhats() -> None:
    service = _fake_service()
    session = _session(ROW)
    with patch.object(ew, "build_service", return_value=service):
        out = await cx.enviar_whatsapp_atualizacao(7, {}, session)
    assert out == {"sent": True, "to": ["5511987654321"], "failed": []}
    sql = str(session.execute.await_args.args[0])
    assert "numberwhats" in sql and "link1" in sql
    number, text = service.send_text.await_args.args
    assert number == "5511987654321"
    assert "https://dl.test/a.zip" in text


@pytest.mark.asyncio
async def test_endpoint_404_when_client_missing() -> None:
    with pytest.raises(HTTPException) as exc:
        await cx.enviar_whatsapp_atualizacao(7, {}, _session(None))
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_endpoint_400_without_number() -> None:
    row = ROW[:4] + (None, ROW[5])
    with pytest.raises(HTTPException) as exc:
        await cx.enviar_whatsapp_atualizacao(7, {}, _session(row))
    assert exc.value.status_code == 400
    assert "WhatsApp" in exc.value.detail


@pytest.mark.asyncio
async def test_endpoint_400_without_link1() -> None:
    row = ROW[:5] + ("  ",)
    with pytest.raises(HTTPException) as exc:
        await cx.enviar_whatsapp_atualizacao(7, {}, _session(row))
    assert exc.value.status_code == 400
    assert "link1" in exc.value.detail


@pytest.mark.asyncio
async def test_endpoint_503_when_not_configured() -> None:
    service = _fake_service(EvolutionNotConfiguredError("x"))
    with (
        patch.object(ew, "build_service", return_value=service),
        pytest.raises(HTTPException) as exc,
    ):
        await cx.enviar_whatsapp_atualizacao(7, {}, _session(ROW))
    assert exc.value.status_code == 503


@pytest.mark.asyncio
async def test_endpoint_502_generic_when_all_fail() -> None:
    service = _fake_service(EvolutionSendError("HTTP 500 secret"))
    with (
        patch.object(ew, "build_service", return_value=service),
        pytest.raises(HTTPException) as exc,
    ):
        await cx.enviar_whatsapp_atualizacao(7, {}, _session(ROW))
    assert exc.value.status_code == 502
    assert "secret" not in exc.value.detail


@pytest.mark.asyncio
async def test_endpoint_partial_success_reports_failed() -> None:
    row = ROW[:4] + ("11 98765-4321; 21 3333-4444", ROW[5])
    service = _fake_service([None, EvolutionSendError("x")])
    with patch.object(ew, "build_service", return_value=service):
        out = await cx.enviar_whatsapp_atualizacao(7, {}, _session(row))
    assert out["to"] == ["5511987654321"]
    assert out["failed"] == ["552133334444"]


@pytest.mark.asyncio
async def test_endpoint_500_generic_on_db_error() -> None:
    session = MagicMock()
    session.execute = AsyncMock(side_effect=RuntimeError("db password leaked"))
    with pytest.raises(HTTPException) as exc:
        await cx.enviar_whatsapp_atualizacao(7, {}, session)
    assert exc.value.status_code == 500
    assert "leaked" not in exc.value.detail
