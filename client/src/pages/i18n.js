import { useEffect, useState } from "react";

/**
 * Lightweight interface internationalisation for the free lane.
 *
 * `t(key)` returns the string for the current UI language, falling back to
 * English for anything a language hasn't translated yet — so adding a language
 * is just adding a (possibly partial) block below, and adding a string is just
 * adding an English key. The UI language is separate from the *answer* language
 * (which can be any of the 20 the model supports); this only controls chrome.
 */

export const UI_LANGS = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
];

const STRINGS = {
  en: {
    yourDocuments: "Your documents",
    orTryExample: "or try an example",
    noFileExample: "No file handy? Try an example",
    addDocTitle: "Add a document to begin",
    addDocBody: "Drop a PDF, text or CSV file into the panel on the left. Once it's ready, ask it anything and every answer cites the page it came from.",
    askAnything: "Ask your document anything",
    askPlaceholder: "Ask about the document…",
    askPlaceholderNoDoc: "Add a document first, then ask…",
    askPlaceholderDeep: "Ask a big, multi-part question — I'll research it…",
    deepDive: "Deep dive",
    deepHintOn: "Plans sub-questions, researches each, then writes one cited report",
    deepHintOff: "Ask in any language · answers cite your document",
    compare: "Compare",
    newChat: "New chat",
    export: "Export",
    copy: "Copy",
    copied: "Copied!",
    oneSource: "1 source",
    sources: "sources",
    confHigh: "High confidence",
    confMed: "Medium confidence",
    confLow: "Low confidence — double-check this",
    howFound: "How it found this",
    foot: "Answers come only from your uploaded document · nothing is stored",
    interface: "Interface",
    sessionBar: "This is your private free session — nothing is saved. Close the tab and it's gone.",
    createAccount: "Create an account to keep it →",
    dropTitle: "Add a document",
    dropBody: "Drag a file here, or click to browse",
    sidebarHint: "Add one or more files — I'll search across all of them. Everything is read in memory for this session only, nothing saved.",
  },
  hi: {
    yourDocuments: "आपके दस्तावेज़",
    orTryExample: "या एक उदाहरण आज़माएँ",
    noFileExample: "फ़ाइल नहीं है? एक उदाहरण आज़माएँ",
    addDocTitle: "शुरू करने के लिए एक दस्तावेज़ जोड़ें",
    addDocBody: "बाईं ओर के पैनल में एक PDF, टेक्स्ट या CSV फ़ाइल डालें। तैयार होने पर, कुछ भी पूछें और हर उत्तर उस पृष्ठ का हवाला देगा जहाँ से वह आया है।",
    askAnything: "अपने दस्तावेज़ से कुछ भी पूछें",
    askPlaceholder: "दस्तावेज़ के बारे में पूछें…",
    askPlaceholderNoDoc: "पहले एक दस्तावेज़ जोड़ें, फिर पूछें…",
    askPlaceholderDeep: "एक बड़ा, बहु-भागीय प्रश्न पूछें — मैं उस पर शोध करूँगा…",
    deepDive: "गहन अध्ययन",
    deepHintOn: "उप-प्रश्नों की योजना बनाता है, हर एक पर शोध करता है, फिर एक उद्धृत रिपोर्ट लिखता है",
    deepHintOff: "किसी भी भाषा में पूछें · उत्तर आपके दस्तावेज़ का हवाला देते हैं",
    compare: "तुलना करें",
    newChat: "नई चैट",
    export: "निर्यात",
    copy: "कॉपी करें",
    copied: "कॉपी हो गया!",
    oneSource: "1 स्रोत",
    sources: "स्रोत",
    confHigh: "उच्च विश्वास",
    confMed: "मध्यम विश्वास",
    confLow: "कम विश्वास — इसे दोबारा जाँचें",
    howFound: "यह कैसे मिला",
    foot: "उत्तर केवल आपके अपलोड किए गए दस्तावेज़ से आते हैं · कुछ भी संग्रहीत नहीं किया जाता",
    interface: "इंटरफ़ेस",
    sessionBar: "यह आपका निजी निःशुल्क सत्र है — कुछ भी सहेजा नहीं जाता। टैब बंद करें और यह चला जाएगा।",
    createAccount: "इसे रखने के लिए खाता बनाएँ →",
    dropTitle: "एक दस्तावेज़ जोड़ें",
    dropBody: "यहाँ फ़ाइल खींचें, या ब्राउज़ करने के लिए क्लिक करें",
    sidebarHint: "एक या अधिक फ़ाइलें जोड़ें — मैं उन सभी में खोजूँगा। सब कुछ केवल इस सत्र के लिए मेमोरी में पढ़ा जाता है, कुछ भी सहेजा नहीं जाता।",
  },
  es: {
    yourDocuments: "Tus documentos",
    orTryExample: "o prueba un ejemplo",
    noFileExample: "¿No tienes un archivo? Prueba un ejemplo",
    addDocTitle: "Añade un documento para empezar",
    addDocBody: "Arrastra un archivo PDF, de texto o CSV al panel de la izquierda. Cuando esté listo, pregúntale lo que quieras y cada respuesta citará la página de la que procede.",
    askAnything: "Pregúntale lo que quieras a tu documento",
    askPlaceholder: "Pregunta sobre el documento…",
    askPlaceholderNoDoc: "Añade un documento primero y luego pregunta…",
    askPlaceholderDeep: "Haz una pregunta grande y con varias partes: la investigaré…",
    deepDive: "Análisis profundo",
    deepHintOn: "Planifica subpreguntas, investiga cada una y escribe un informe con citas",
    deepHintOff: "Pregunta en cualquier idioma · las respuestas citan tu documento",
    compare: "Comparar",
    newChat: "Nuevo chat",
    export: "Exportar",
    copy: "Copiar",
    copied: "¡Copiado!",
    oneSource: "1 fuente",
    sources: "fuentes",
    confHigh: "Confianza alta",
    confMed: "Confianza media",
    confLow: "Confianza baja: verifícalo",
    howFound: "Cómo lo encontró",
    foot: "Las respuestas provienen solo de tu documento · no se guarda nada",
    interface: "Interfaz",
    sessionBar: "Esta es tu sesión gratuita privada: no se guarda nada. Cierra la pestaña y desaparece.",
    createAccount: "Crea una cuenta para conservarlo →",
    dropTitle: "Añadir un documento",
    dropBody: "Arrastra un archivo aquí o haz clic para buscar",
    sidebarHint: "Añade uno o más archivos: buscaré en todos. Todo se lee en memoria solo para esta sesión, no se guarda nada.",
  },
  fr: {
    yourDocuments: "Vos documents",
    orTryExample: "ou essayez un exemple",
    noFileExample: "Pas de fichier ? Essayez un exemple",
    addDocTitle: "Ajoutez un document pour commencer",
    addDocBody: "Déposez un fichier PDF, texte ou CSV dans le panneau de gauche. Une fois prêt, posez-lui n'importe quelle question et chaque réponse citera la page d'où elle provient.",
    askAnything: "Posez n'importe quelle question à votre document",
    askPlaceholder: "Posez une question sur le document…",
    askPlaceholderNoDoc: "Ajoutez d'abord un document, puis posez votre question…",
    askPlaceholderDeep: "Posez une grande question à plusieurs volets — je vais la rechercher…",
    deepDive: "Analyse approfondie",
    deepHintOn: "Planifie des sous-questions, recherche chacune, puis rédige un rapport cité",
    deepHintOff: "Posez votre question dans n'importe quelle langue · les réponses citent votre document",
    compare: "Comparer",
    newChat: "Nouveau chat",
    export: "Exporter",
    copy: "Copier",
    copied: "Copié !",
    oneSource: "1 source",
    sources: "sources",
    confHigh: "Confiance élevée",
    confMed: "Confiance moyenne",
    confLow: "Confiance faible — à vérifier",
    howFound: "Comment c'est trouvé",
    foot: "Les réponses proviennent uniquement de votre document · rien n'est conservé",
    interface: "Interface",
    sessionBar: "Ceci est votre session gratuite privée — rien n'est enregistré. Fermez l'onglet et tout disparaît.",
    createAccount: "Créez un compte pour le conserver →",
    dropTitle: "Ajouter un document",
    dropBody: "Déposez un fichier ici ou cliquez pour parcourir",
    sidebarHint: "Ajoutez un ou plusieurs fichiers — je chercherai dans tous. Tout est lu en mémoire pour cette session uniquement, rien n'est enregistré.",
  },
  de: {
    yourDocuments: "Ihre Dokumente",
    orTryExample: "oder ein Beispiel ausprobieren",
    noFileExample: "Keine Datei zur Hand? Probieren Sie ein Beispiel",
    addDocTitle: "Fügen Sie ein Dokument hinzu, um zu beginnen",
    addDocBody: "Ziehen Sie eine PDF-, Text- oder CSV-Datei in das linke Feld. Sobald sie bereit ist, stellen Sie eine beliebige Frage, und jede Antwort nennt die Seite, von der sie stammt.",
    askAnything: "Fragen Sie Ihr Dokument alles",
    askPlaceholder: "Fragen Sie etwas zum Dokument…",
    askPlaceholderNoDoc: "Fügen Sie zuerst ein Dokument hinzu und fragen Sie dann…",
    askPlaceholderDeep: "Stellen Sie eine große, mehrteilige Frage — ich recherchiere sie…",
    deepDive: "Tiefenanalyse",
    deepHintOn: "Plant Teilfragen, recherchiert jede und schreibt einen Bericht mit Quellen",
    deepHintOff: "Fragen Sie in jeder Sprache · Antworten nennen Ihr Dokument",
    compare: "Vergleichen",
    newChat: "Neuer Chat",
    export: "Exportieren",
    copy: "Kopieren",
    copied: "Kopiert!",
    oneSource: "1 Quelle",
    sources: "Quellen",
    confHigh: "Hohe Zuversicht",
    confMed: "Mittlere Zuversicht",
    confLow: "Geringe Zuversicht — bitte prüfen",
    howFound: "Wie es gefunden wurde",
    foot: "Antworten stammen nur aus Ihrem hochgeladenen Dokument · nichts wird gespeichert",
    interface: "Oberfläche",
    sessionBar: "Dies ist Ihre private kostenlose Sitzung — nichts wird gespeichert. Schließen Sie den Tab und es ist weg.",
    createAccount: "Erstellen Sie ein Konto, um es zu behalten →",
    dropTitle: "Dokument hinzufügen",
    dropBody: "Datei hierher ziehen oder zum Durchsuchen klicken",
    sidebarHint: "Fügen Sie eine oder mehrere Dateien hinzu — ich durchsuche sie alle. Alles wird nur für diese Sitzung im Speicher gelesen, nichts wird gespeichert.",
  },
};

export function readUiLang() {
  try {
    const v = localStorage.getItem("mg-ui-lang");
    if (v && STRINGS[v]) return v;
  } catch (e) { /* ignore */ }
  return "en";
}

export function useUiLang() {
  const [uiLang, setUiLang] = useState(readUiLang);
  useEffect(() => {
    try { localStorage.setItem("mg-ui-lang", uiLang); } catch (e) { /* ignore */ }
  }, [uiLang]);
  return [uiLang, setUiLang];
}

/** Returns a translate function for the given UI language, English-fallback. */
export function makeT(uiLang) {
  const table = STRINGS[uiLang] || STRINGS.en;
  return (key) => table[key] || STRINGS.en[key] || key;
}