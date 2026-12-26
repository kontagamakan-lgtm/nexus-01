import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, HardDrive, Lock, Scale, ShieldCheck } from 'lucide-react';

function LegalShell({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/parametres"
        className="inline-flex items-center gap-2 text-sm text-ink-dim transition hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Retour aux paramètres
      </Link>
      <section className="rounded-2xl border border-line bg-panel p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <span className="text-neon">{icon}</span> {title}
        </h2>
        <p className="mt-1 text-sm text-ink-dim">{subtitle}</p>
        <div className="mt-5 space-y-4 text-sm leading-relaxed text-ink-dim">{children}</div>
      </section>
      <p className="text-center text-xs text-ink-dim">
        Version 1.2.0 · Décembre 2026 · Ce texte est un résumé pratique, pas un avis juridique.
      </p>
    </div>
  );
}

export function Privacy() {
  return (
    <LegalShell
      title="Confidentialité"
      subtitle="Vos données restent sur cet ordinateur."
      icon={<Lock className="h-5 w-5" aria-hidden="true" />}
    >
      <p>
        NEXUS-01 ne possède aucun serveur. Aucune tâche, aucune réponse et aucune clé ne sont
        envoyées à l'éditeur. L'application ne demande aucun compte et ne crée aucun profil.
      </p>
      <h3 className="font-semibold text-ink">Données enregistrées</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          Tâches, messages, scores, modèles et réglages : dans{' '}
          <code className="break-all rounded bg-panel-2 px-1.5 py-0.5 font-mono text-xs">
            %APPDATA%\NEXUS-01\nexus-01-data.json
          </code>
          .
        </li>
        <li>
          Clés API et clé réseau Magnitude : chiffrées par Windows (DPAPI). Elles n'apparaissent
          jamais dans l'interface et elles sont absentes de l'export. Une sauvegarde complète
          contient les clés chiffrées.
        </li>
        <li>
          Le fichier local est chiffré par Windows. Les artefacts de travail le sont aussi :
          exécutions, traces, audit, index des documents, mémoire projet, propositions, plannings,
          métriques, budget, auto-évolution, autonomie, notifications, transactions, captures,
          journal du coffre et journal technique. Une clé locale aléatoire, elle-même protégée par
          Windows, sert à les chiffrer.
        </li>
        <li>
          Journal technique : <code className="font-mono text-xs">nexus-01.log</code>, chiffré.
          Il contient des erreurs et des noms de modèles. Il ne contient pas volontairement le
          texte de vos demandes. « Effacer toutes mes données » le supprime.
        </li>
      </ul>
      <h3 className="font-semibold text-ink">Requêtes vers votre fournisseur</h3>
      <p>
        Chaque demande part directement vers l'adresse que vous configurez (OpenAI, OpenRouter,
        Ollama local, etc.). Les règles de confidentialité de ce fournisseur s'appliquent à ces
        échanges. NEXUS-01 n'intercepte rien.
      </p>
      <h3 className="font-semibold text-ink">Exports et sauvegardes</h3>
      <p>
        L'export des données produit un fichier chiffré par Windows et sans les clés API ni la clé
        réseau Magnitude. Seul NEXUS-01, sur le compte Windows qui l'a créé, peut le relire.
      </p>
      <p>
        Une sauvegarde complète copie le fichier de données chiffré, qui contient les clés API et
        la clé réseau Magnitude chiffrées, le coffre chiffré, la clé locale des artefacts protégée
        par Windows et les
        fichiers de travail chiffrés : traces, journal d'audit, journal du coffre, index, mémoire
        projet, propositions, plannings, métriques, budget, auto-évolution, autonomie,
        notifications, transactions, captures et exécutions de l'agent. Le manifeste de la
        sauvegarde et, si la mémoire Obsidian est active, le cerveau Obsidian sont copiés en clair.
        Le dossier de sauvegarde n'est pas chiffré en entier.
      </p>
      <p>
        Restaurer une sauvegarde sur le même compte Windows remet les clés API et la clé réseau
        Magnitude. Sur un autre compte ou un autre ordinateur, le fichier de données est illisible
        et les clés doivent être saisies à nouveau. Restaurer un export ne remet jamais les clés.
      </p>
      <h3 className="font-semibold text-ink">Mémoire Obsidian (facultative)</h3>
      <p>
        Si vous l'activez, les tâches et les messages terminés sont copiés en clair dans le dossier
        Obsidian que vous choisissez. Les modèles 3D enregistrés le sont aussi dans `03_Modeles`
        (script Sculta, note Markdown, aperçu PNG et plan SVG). Ces notes ne sont pas chiffrées et
        tout compte qui ouvre le dossier peut les lire. « Effacer toutes mes données » ne les
        supprime pas : désactivez la mémoire ou effacez le dossier vous-même.
      </p>
      <h3 className="font-semibold text-ink">Aucun traceur</h3>
      <p>
        Pas de cookie, pas de publicité, pas de mesure d'audience, pas de télémétrie. Aucun script
        externe ne s'exécute dans l'interface.
      </p>
      <h3 className="font-semibold text-ink">Supprimer vos données</h3>
      <p className="flex items-start gap-2">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
        <span>Paramètres → « Effacer toutes mes données » applique la liste complète ci-dessous.</span>
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong className="font-medium text-ink">Partent :</strong> tâches, messages, scores,
          modèles, réglages, clé API, clé locale des artefacts, coffre, exécutions de l'agent,
          traces, journal d'audit, index des documents, mémoire projet, bibliothèque CAO,
          propositions, plannings, métriques, budget, auto-évolution, autonomie, notifications,
          transactions, captures du navigateur, sauvegardes complètes et journal technique. Une
          nouvelle clé locale aléatoire est recréée aussitôt, sans lien avec les données effacées.
        </li>
        <li>
          <strong className="font-medium text-ink">Restent :</strong> les copies de secours locales
          du fichier de données, qui contiennent les données chiffrées et la clé chiffrée, le dossier
          Obsidian si vous l'avez activé, et le cache du navigateur intégré. La case{' '}
          « Supprimer aussi les copies de secours locales » de la confirmation retire ces copies.
          Supprimer le dossier{' '}
          <code className="break-all font-mono text-xs">%APPDATA%\NEXUS-01</code> retire tous ces
          restes.
        </li>
      </ul>
      <p className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-neon-lime" aria-hidden="true" />
        Aucune donnée d'âge, de facturation ou de contact n'est demandée ni conservée.
      </p>
      <h3 className="font-semibold text-ink">Vos droits (RGPD)</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          Accès et portabilité : le bouton d'export produit un fichier chiffré, lisible par
          NEXUS-01 sur ce compte Windows.
        </li>
        <li>Rectification : modifiez ou supprimez un modèle dans le Hub.</li>
        <li>
          Effacement : « Effacer toutes mes données » retire tout ce qui est listé dans
          « Supprimer vos données ». La case « Supprimer aussi les copies de secours locales »
          retire aussi ces copies. Le dossier Obsidian et le cache du navigateur restent ;
          supprimer le dossier %APPDATA%\NEXUS-01 retire tous ces restes.
        </li>
        <li>
          Aucun profilage, aucune publicité, aucun transfert à l'éditeur. Comme il ne reçoit rien,
          il n'a aucune donnée personnelle à communiquer.
        </li>
      </ul>
    </LegalShell>
  );
}

export function Terms() {
  return (
    <LegalShell
      title="Conditions d'utilisation"
      subtitle="Un outil local, fourni en l'état."
      icon={<Scale className="h-5 w-5" aria-hidden="true" />}
    >
      <p>
        NEXUS-01 est une application de bureau gratuite. Elle envoie vos demandes à un fournisseur
        d'IA que vous choisissez. Elle est fournie « en l'état », sans garantie de résultat.
      </p>
      <h3 className="font-semibold text-ink">Éditeur</h3>
      <p>
        Freedom K
        <br />
        Adresse : J9J 2V2
        <br />
        Contact :{' '}
        <a
          href="mailto:kojoapp98@gmail.com"
          className="text-neon underline decoration-neon/40 underline-offset-2 transition hover:text-ink"
        >
          kojoapp98@gmail.com
        </a>
      </p>
      <h3 className="font-semibold text-ink">Coûts et remboursement</h3>
      <p>
        L'application ne demande aucun paiement : aucun remboursement ne s'applique. Votre
        fournisseur facture ses appels, y compris l'appel au modèle juge. Vérifiez ses tarifs.
      </p>
      <h3 className="font-semibold text-ink">Vos responsabilités</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Vérifier les réponses : un modèle peut se tromper ou inventer.</li>
        <li>Respecter la loi et les conditions de votre fournisseur.</li>
        <li>Protéger votre clé API et votre ordinateur.</li>
      </ul>
      <h3 className="font-semibold text-ink">Données locales et mémoire</h3>
      <p>
        La mémoire Obsidian est facultative. Elle écrit des notes en clair dans le dossier que vous
        choisissez. L'éditeur ne reçoit ni ces notes ni vos autres données. Protégez ce dossier comme
        le reste de vos fichiers.
      </p>
      <h3 className="font-semibold text-ink">Responsabilité</h3>
      <p>
        L'éditeur n'est pas responsable des coûts facturés par votre fournisseur, ni des dommages
        indirects liés à l'usage de l'application. Les lois locales s'appliquent.
      </p>
      <h3 className="font-semibold text-ink">Licence</h3>
      <p>
        Logiciel propriétaire, tous droits réservés. Voir le fichier <code className="font-mono text-xs">LICENSE</code>{' '}
        livré avec le projet.
      </p>
      <h3 className="font-semibold text-ink">Logiciels externes facultatifs</h3>
      <p>
        Sculta, sculta-print et les serveurs MCP sont des logiciels séparés, non fournis avec
        NEXUS-01. Vous les installez et les configurez vous-même ; leurs licences et leurs
        responsabilités s'appliquent à leur usage. Sculta est publié sous licence GPL-3.0-or-later.
        MarkItDown et markitdown-mcp (optionnels, externes, non fournis) sont publiés sous licence
        MIT, Copyright Microsoft Corporation ; l’adaptateur local désactive les plugins, l’OCR
        cloud, l’audio, YouTube et Azure.
      </p>
      <h3 className="font-semibold text-ink">Bibliothèques tierces</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Electron, React, React Router, Tailwind CSS, Vite : licence MIT.</li>
        <li>
          three.js 0.187.0 (visualiseur 3D local et carte 3D de l’évolution) : licence MIT,
          Copyright © 2010-2026 three.js authors.
        </li>
        <li>Lucide (icônes) : licence ISC.</li>
        <li>Aucune image tierce, aucune police embarquée : les polices viennent de Windows.</li>
      </ul>
    </LegalShell>
  );
}
