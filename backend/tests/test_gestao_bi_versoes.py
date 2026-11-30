"""Tests for the B.I. clients-per-version (versaoat) chart endpoint."""
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import OperationalError

from src.api.routers.gestao import _count_by_version, bi_status, bi_versoes, bi_versoes_camadas


def _session(rows: list[tuple]) -> MagicMock:
    result = MagicMock()
    result.fetchall.return_value = rows
    session = MagicMock()
    session.execute = AsyncMock(return_value=result)
    return session


@pytest.mark.asyncio
async def test_versoes_filters_status_and_groups() -> None:
    session = _session([("3.01", 40, 25), ("3.00", 12, 0), ("SEM VERSÃO", 3, None)])

    out = await bi_versoes({}, session)

    sql = str(session.execute.await_args.args[0])
    params = session.execute.await_args.args[1]
    assert "versaoat" in sql and "GROUP BY" in sql
    assert "qtdsistemas = 1" in sql
    assert set(params.values()) == {"6 - ATIVO", "4 - BASE", "7 - ATIVO VPU"}
    assert out == [
        {"versao": "3.01", "total": 40, "single_system": 25},
        {"versao": "3.00", "total": 12, "single_system": 0},
        {"versao": "SEM VERSÃO", "total": 3, "single_system": 0},
    ]


@pytest.mark.asyncio
async def test_versoes_db_error_returns_generic_500() -> None:
    session = MagicMock()
    session.execute = AsyncMock(side_effect=OperationalError("SELECT", {}, Exception("db password leaked")))

    with pytest.raises(HTTPException) as exc:
        await bi_versoes({}, session)

    assert exc.value.status_code == 500
    assert "password" not in str(exc.value.detail)


@pytest.mark.asyncio
async def test_versoes_camadas_uses_versao_column() -> None:
    session = _session([("12.1.0", 30), ("SEM VERSÃO", 2)])

    out = await bi_versoes_camadas({}, session)

    sql = str(session.execute.await_args.args[0])
    params = session.execute.await_args.args[1]
    assert "TRIM(versao)" in sql and "versaoat" not in sql
    assert "qtdsistemas" not in sql
    assert set(params.values()) == {"6 - ATIVO", "4 - BASE", "7 - ATIVO VPU"}
    assert out == [{"versao": "12.1.0", "total": 30}, {"versao": "SEM VERSÃO", "total": 2}]


@pytest.mark.asyncio
async def test_count_by_version_rejects_unknown_column() -> None:
    with pytest.raises(ValueError):
        await _count_by_version(MagicMock(), "razao; DROP TABLE x", "evt")


@pytest.mark.asyncio
async def test_status_counts_all_statuses() -> None:
    session = _session([("6 - ATIVO", 120), ("9 - INATIVO", 40), ("SEM STATUS", 1)])

    out = await bi_status({}, session)

    sql = str(session.execute.await_args.args[0])
    assert "GROUP BY" in sql and "WHERE" not in sql
    assert out == [
        {"status": "6 - ATIVO", "total": 120},
        {"status": "9 - INATIVO", "total": 40},
        {"status": "SEM STATUS", "total": 1},
    ]
