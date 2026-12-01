"""Sends WhatsApp text messages through the Evolution API (v2).

Endpoint used: ``POST {base_url}/message/sendText/{instance}`` with header ``apikey``
and JSON body ``{"number": "...", "text": "..."}``.

Uses ``urllib`` from the standard library inside ``asyncio.to_thread`` so no new
runtime dependency is needed (same approach as ``linx_releases``).
"""
from __future__ import annotations

import asyncio
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass

from src.logger import logger

SEND_TIMEOUT_SECONDS = 20
BRAZIL_DDI = "55"
_NON_DIGITS = re.compile(r"\D")
_SEPARATORS = re.compile(r"[,;/|\n]+")


def _mask(number: str) -> str:
    return "*" * max(len(number) - 4, 0) + number[-4:]


class EvolutionNotConfiguredError(Exception):
    """Raised when EVOLUTION_API_URL / EVOLUTION_API_KEY / EVOLUTION_INSTANCE are missing."""


class EvolutionSendError(Exception):
    """Raised when the Evolution API refuses or fails to deliver the message."""


def normalize_number(raw: str) -> str | None:
    """Keeps only digits and adds the Brazil DDI (55) for local numbers (DDD + number).

    Returns None when the value cannot be a valid WhatsApp number.
    """
    digits = _NON_DIGITS.sub("", raw or "")
    if digits.startswith("00"):
        digits = digits[2:]
    if len(digits) in (10, 11):  # DDD + 8/9 digits, without DDI
        digits = BRAZIL_DDI + digits
    if len(digits) < 12 or len(digits) > 15:
        return None
    return digits


def parse_numbers(raw: str | None) -> list[str]:
    """Splits a numberwhats field (may contain several numbers) into normalized numbers."""
    if not raw:
        return []
    out: list[str] = []
    for part in _SEPARATORS.split(raw):
        number = normalize_number(part)
        if number and number not in out:
            out.append(number)
    return out


@dataclass(frozen=True)
class EvolutionConfig:
    base_url: str
    api_key: str
    instance: str

    @property
    def is_complete(self) -> bool:
        return bool(self.base_url and self.api_key and self.instance)

    def send_text_url(self) -> str:
        instance = urllib.parse.quote(self.instance, safe="")
        return f"{self.base_url.rstrip('/')}/message/sendText/{instance}"


def _post_json(url: str, api_key: str, payload: dict[str, str]) -> int:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={"Content-Type": "application/json", "apikey": api_key},
    )
    with urllib.request.urlopen(req, timeout=SEND_TIMEOUT_SECONDS) as resp:  # noqa: S310
        status: int = resp.status
        return status


class EvolutionWhatsAppService:
    def __init__(self, config: EvolutionConfig) -> None:
        self._config = config

    async def send_text(self, number: str, text: str) -> None:
        if not self._config.is_complete:
            raise EvolutionNotConfiguredError("Evolution API is not configured")
        url = self._config.send_text_url()
        try:
            status = await asyncio.to_thread(
                _post_json, url, self._config.api_key, {"number": number, "text": text}
            )
        except urllib.error.HTTPError as exc:
            body = ""
            try:
                body = exc.read().decode("utf-8", errors="replace")[:500]
            except Exception:  # noqa: BLE001 - body is only used for logging
                body = ""
            logger.error("evolution_send_http_error", status=exc.code, body=body, number=_mask(number))
            raise EvolutionSendError(f"Evolution API returned HTTP {exc.code}") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            logger.error("evolution_send_network_error", error=str(exc), number=_mask(number))
            raise EvolutionSendError("Evolution API unreachable") from exc

        if status not in (200, 201):
            logger.error("evolution_send_unexpected_status", status=status, number=_mask(number))
            raise EvolutionSendError(f"Evolution API returned HTTP {status}")
        logger.info("evolution_send_ok", number=_mask(number))


def build_service() -> EvolutionWhatsAppService:
    from src.config import settings

    return EvolutionWhatsAppService(
        EvolutionConfig(
            base_url=settings.evolution_api_url,
            api_key=settings.evolution_api_key,
            instance=settings.evolution_instance,
        )
    )
