# Misura: servono verbecc o UniMorph per le forme dei verbi? (5 dicembre 2026)

**Domanda.** Il lessico delle forme (Morph-it!) copre i verbi abbastanza? Si guadagna qualcosa aggiungendo le forme di **verbecc** (coniugatore) o di **UniMorph** (tabelle di flessione da Wiktionary)?

**Come si è misurato.** Si sono presi tutti i token verbali (VERB e AUX) dei due treebank italiani scaricati (ISDT e MarkIT, parte di addestramento, 37.083 token) e si è contato quanti non sono tra le forme verbali di Morph-it!, e quanti di questi avrebbero recuperato verbecc (7.839 verbi coniugati con i suoi dati italiani) e UniMorph (`ita`, 10.009 lemmi, 410.444 forme). I testi dei treebank sono giornalistici e giuridici: più difficili dei testi per bambini.

| | Token verbali | % |
| --- | --- | --- |
| Totale | 37.083 | 100 |
| Non tra le forme verbali di Morph-it! | 310 | 0,84 |
| Recuperabili con verbecc | 120 | 0,32 |
| Recuperabili con UniMorph | 67 | 0,18 |
| Recuperabili con almeno uno dei due | 135 | 0,36 |

Contando tutti i token (257.793 parole alfabetiche) il guadagno massimo dei due insieme è circa **0,05%**: una parola ogni 2.000. Molte delle parole «recuperate» sono participi passati (previsto, discusso, concesso) che Morph-it! conosce già come aggettivi. I casi davvero nuovi sono pochi (por, indur, debbo, morrà, sgomita, mixano, prenditi).
Sul nostro corpus di prova, le forme sconosciute sono 2 errori su 134 nei testi di sviluppo.

**Licenze (il punto che conta).**
- verbecc: il codice Python è LGPL-3.0, ma i **dati italiani** (`conjugations-it.xml`, `verbs-it.xml`: modelli di coniugazione derivati da Verbiste di Pierre Sarrazin, generati da Sekou Diao) sono **GPL versione 2 o successiva**. Incorporarli nel programma (anche riscrivendo il coniugatore in Rust con quei dati) renderebbe il programma sotto GPL, e la GPL non ammette il vincolo «non commerciale» dei pittogrammi e del treebank. Non si può.
- UniMorph: CC BY-SA (i dati vengono da Wiktionary), come Morph-it!: si potrebbe usare come file separato e con la sua licenza.

**Conclusione.** Non vale la pena adesso. Il guadagno è trascurabile e verbecc ha un problema di licenza serio. Se i dati del pilota (le correzioni anonime e le parole senza analisi) mostreranno forme verbali sconosciute ricorrenti, si aggiunge UniMorph come file separato (con la sua attribuzione) e si misura con `caa-eval` prima e dopo.
