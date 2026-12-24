---
name: vibe-journal
description: Journal Vibe-Trading : analyser le profil, les biais et le suivi de thèse à partir d’un journal ou de notes fournis.
---
# /vibe-journal

{{prompt}}

Lis les compétences journal-comportement, compte-miroir, these-suivi et
plan-trading avec skill_read. Analyse uniquement l’export ou les notes fournis.
Vérifie format, période, devise, frais, dividendes et positions ouvertes.
Calcule le profil et les quatre diagnostics (disposition, surtrading,
poursuite, ancrage) avec des preuves numériques, ou écris « non concluant » si
l’échantillon est trop petit. Si une thèse est fournie, mets à jour ses
hypothèses et ses lignes rouges sans changer les règles passées. Ne modifie
aucun journal et ne passe aucun ordre. Termine par les limites et une question
de revue.
