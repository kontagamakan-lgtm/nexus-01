#!/usr/bin/env python3
"""Génère les fichiers réels utilisés par les tests optionnels MarkItDown.

Dépendances de génération uniquement : pip install xlwt msgforge
"""
from pathlib import Path

import xlwt
from msgforge import Message

OUT = Path(__file__).resolve().parent


def build_xls() -> None:
    book = xlwt.Workbook(encoding="utf-8")
    sheet = book.add_sheet("Ventes")
    rows = [
        ["Poste", "Montant"],
        ["Logiciel", 1250],
        ["Formation MarkItDownXls", 480],
        ["Prévision", 320],
        ["Total", 2050],
    ]
    for row_index, row in enumerate(rows):
        for col_index, value in enumerate(row):
            sheet.write(row_index, col_index, value)
    book.save(str(OUT / "rapport-ventes.xls"))


def build_msg() -> None:
    message = Message(
        subject="Rapport trimestriel MarkItDownMsg",
        sender=("alice@example.test", "Alice Martin"),
        to=[("bob@example.test", "Bob Durand")],
        text_body=(
            "Bonjour équipe,\n\n"
            "Voici le compte rendu Outlook MarkItDownMsg.\n\n"
            "Cordialement,\nAlice"
        ),
        html_body=(
            "<p>Bonjour équipe,</p>"
            "<p>Voici le compte rendu Outlook MarkItDownMsg.</p>"
            "<p>Cordialement,<br>Alice</p>"
        ),
    )
    message.save(str(OUT / "courriel-outlook.msg"))


if __name__ == "__main__":
    build_xls()
    build_msg()
    print("Fixtures MarkItDown générées dans", OUT)
