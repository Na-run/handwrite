import { load, save } from './storage.js';

const KEY = 'lang';

const T = {
  en: {
    heroTitle: 'Text to Handwriting Converter',
    heroLead: 'A free handwriting generator: turn typed text into handwritten notes, letters and practice sheets on ruled, grid or dotted paper, then download a PDF or PNG.',
    chipFree: 'Free', chipNoSignup: 'No signup', chipNoWatermark: 'No watermark', chipPrivate: 'Your text isn’t uploaded',
    textLabel: 'Your text', textPlaceholder: 'Type or paste your text here…',
    exampleText: 'Example text', clearText: 'Clear text',
    styleTitle: 'Handwriting style', searchFonts: 'Search handwriting styles…',
    inkTitle: 'Ink', settingsTitle: 'Settings',
    downloadPDF: 'Download PDF', pngAll: 'PNG, all pages', pngThis: 'PNG, this page',
    print: 'Print', share: 'Share', fitToWidth: 'Fit to width', pageLabel: 'Page',
    resetSettings: 'Reset settings', eraseData: 'Erase text and saved settings',
    previewTitle: 'Live handwriting preview',
    statsFormat: '{chars} characters · {words} words · {pages} {pageWord}',
    pageWordSingular: 'page', pageWordPlural: 'pages',
    msgSettingsReset: 'Settings reset.', msgErased: 'Text and saved settings erased.',
    msgPreparingPNG: 'Preparing PNG…', msgDownloadedPNG: 'Downloaded page {n} as PNG.',
    msgDownloadedPNGs: 'Downloaded {n} PNG files as ZIP.', msgPreparingPDF: 'Building PDF page {i} of {n}…',
    msgDownloadedPDF: 'Downloaded handwriting.pdf.',
    msgExportFailed: 'Export failed: {error}. Try fewer pages or a lower zoom, then retry.',
    msgLinkCopied: 'Link copied to clipboard.',
    msgShareFailed: 'Could not share. Copy the URL manually.',
    noteLimit: 'Limit: 20,000 characters. Longer text flows onto extra pages.',
    noteScript: 'These fonts cover Latin characters. Other scripts fall back to a system font and won’t look handwritten.',
    about: 'About us', contact: 'Contact', privacy: 'Privacy policy',
    disclaimer: 'Disclaimer', terms: 'Terms of use', features: 'Features',
    presets: 'Quick presets',
  },
  es: {
    heroTitle: 'Convertidor de texto a manuscrito',
    heroLead: 'Un generador de escritura a mano gratis: convierte texto en notas, cartas y hojas de práctica manuscritas y descarga un PDF o PNG.',
    chipFree: 'Gratis', chipNoSignup: 'Sin registro', chipNoWatermark: 'Sin marca de agua', chipPrivate: 'Tu texto no se sube',
    textLabel: 'Tu texto', textPlaceholder: 'Escribe o pega tu texto aquí…',
    exampleText: 'Texto de ejemplo', clearText: 'Borrar texto',
    styleTitle: 'Estilo de letra', searchFonts: 'Buscar estilos…',
    inkTitle: 'Tinta', settingsTitle: 'Ajustes',
    downloadPDF: 'Descargar PDF', pngAll: 'PNG, todas las páginas', pngThis: 'PNG, esta página',
    print: 'Imprimir', share: 'Compartir', fitToWidth: 'Ajustar al ancho', pageLabel: 'Página',
    resetSettings: 'Restablecer ajustes', eraseData: 'Borrar texto y ajustes',
    previewTitle: 'Vista previa en vivo',
    statsFormat: '{chars} caracteres · {words} palabras · {pages} {pageWord}',
    pageWordSingular: 'página', pageWordPlural: 'páginas',
    msgSettingsReset: 'Ajustes restablecidos.', msgErased: 'Texto y ajustes borrados.',
    msgPreparingPNG: 'Preparando PNG…', msgDownloadedPNG: 'Página {n} descargada como PNG.',
    msgDownloadedPNGs: '{n} archivos PNG descargados como ZIP.', msgPreparingPDF: 'Creando página PDF {i} de {n}…',
    msgDownloadedPDF: 'handwriting.pdf descargado.',
    msgExportFailed: 'Error al exportar: {error}. Prueba con menos páginas o menor zoom.',
    msgLinkCopied: 'Enlace copiado al portapapeles.',
    msgShareFailed: 'No se pudo compartir. Copia la URL manualmente.',
    noteLimit: 'Límite: 20.000 caracteres. El texto más largo pasa a páginas extra.',
    noteScript: 'Estas fuentes cubren caracteres latinos. Otros alfabetos usan una fuente del sistema.',
    about: 'Nosotros', contact: 'Contacto', privacy: 'Privacidad',
    disclaimer: 'Aviso legal', terms: 'Términos de uso', features: 'Funciones',
    presets: 'Ajustes rápidos',
  },
  fr: {
    heroTitle: 'Convertisseur de texte en écriture manuscrite',
    heroLead: 'Un générateur d’écriture manuscrite gratuit : transformez votre texte en notes, lettres et fiches d’entraînement manuscrites, puis téléchargez un PDF ou un PNG.',
    chipFree: 'Gratuit', chipNoSignup: 'Sans inscription', chipNoWatermark: 'Sans filigrane', chipPrivate: 'Votre texte n’est pas envoyé',
    textLabel: 'Votre texte', textPlaceholder: 'Tapez ou collez votre texte ici…',
    exampleText: 'Texte d’exemple', clearText: 'Effacer le texte',
    styleTitle: 'Style d’écriture', searchFonts: 'Rechercher des styles…',
    inkTitle: 'Encre', settingsTitle: 'Réglages',
    downloadPDF: 'Télécharger le PDF', pngAll: 'PNG, toutes les pages', pngThis: 'PNG, cette page',
    print: 'Imprimer', share: 'Partager', fitToWidth: 'Ajuster à la largeur', pageLabel: 'Page',
    resetSettings: 'Réinitialiser', eraseData: 'Effacer texte et réglages',
    previewTitle: 'Aperçu en direct',
    statsFormat: '{chars} caractères · {words} mots · {pages} {pageWord}',
    pageWordSingular: 'page', pageWordPlural: 'pages',
    msgSettingsReset: 'Réglages réinitialisés.', msgErased: 'Texte et réglages effacés.',
    msgPreparingPNG: 'Préparation du PNG…', msgDownloadedPNG: 'Page {n} téléchargée en PNG.',
    msgDownloadedPNGs: '{n} fichiers PNG téléchargés en ZIP.', msgPreparingPDF: 'Création de la page PDF {i} sur {n}…',
    msgDownloadedPDF: 'handwriting.pdf téléchargé.',
    msgExportFailed: 'Échec de l’export : {error}. Essayez moins de pages ou un zoom plus faible.',
    msgLinkCopied: 'Lien copié dans le presse-papiers.',
    msgShareFailed: 'Impossible de partager. Copiez l’URL manuellement.',
    noteLimit: 'Limite : 20 000 caractères. Le texte plus long passe sur des pages supplémentaires.',
    noteScript: 'Ces polices couvrent les caractères latins. Les autres écritures utilisent une police système.',
    about: 'À propos', contact: 'Contact', privacy: 'Confidentialité',
    disclaimer: 'Avertissement', terms: 'Conditions', features: 'Fonctionnalités',
    presets: 'Préréglages rapides',
  },
  de: {
    heroTitle: 'Text-zu-Handschrift-Konverter',
    heroLead: 'Ein kostenloser Handschrift-Generator: Verwandle Text in handgeschriebene Notizen, Briefe und Übungsblätter und lade ein PDF oder PNG herunter.',
    chipFree: 'Kostenlos', chipNoSignup: 'Ohne Anmeldung', chipNoWatermark: 'Ohne Wasserzeichen', chipPrivate: 'Dein Text wird nicht hochgeladen',
    textLabel: 'Dein Text', textPlaceholder: 'Schreibe oder füge deinen Text hier ein…',
    exampleText: 'Beispieltext', clearText: 'Text löschen',
    styleTitle: 'Schriftstil', searchFonts: 'Schriftstile suchen…',
    inkTitle: 'Tinte', settingsTitle: 'Einstellungen',
    downloadPDF: 'PDF herunterladen', pngAll: 'PNG, alle Seiten', pngThis: 'PNG, diese Seite',
    print: 'Drucken', share: 'Teilen', fitToWidth: 'An Breite anpassen', pageLabel: 'Seite',
    resetSettings: 'Einstellungen zurücksetzen', eraseData: 'Text und Einstellungen löschen',
    previewTitle: 'Live-Vorschau',
    statsFormat: '{chars} Zeichen · {words} Wörter · {pages} {pageWord}',
    pageWordSingular: 'Seite', pageWordPlural: 'Seiten',
    msgSettingsReset: 'Einstellungen zurückgesetzt.', msgErased: 'Text und Einstellungen gelöscht.',
    msgPreparingPNG: 'PNG wird vorbereitet…', msgDownloadedPNG: 'Seite {n} als PNG heruntergeladen.',
    msgDownloadedPNGs: '{n} PNG-Dateien als ZIP heruntergeladen.', msgPreparingPDF: 'PDF-Seite {i} von {n} wird erstellt…',
    msgDownloadedPDF: 'handwriting.pdf heruntergeladen.',
    msgExportFailed: 'Export fehlgeschlagen: {error}. Versuche es mit weniger Seiten oder kleinerem Zoom.',
    msgLinkCopied: 'Link in die Zwischenablage kopiert.',
    msgShareFailed: 'Teilen fehlgeschlagen. Kopieren Sie die URL manuell.',
    noteLimit: 'Limit: 20.000 Zeichen. Längerer Text läuft auf zusätzliche Seiten.',
    noteScript: 'Diese Schriften decken lateinische Zeichen ab. Andere Schriften fallen auf eine Systemschrift zurück.',
    about: 'Über uns', contact: 'Kontakt', privacy: 'Datenschutz',
    disclaimer: 'Haftungsausschluss', terms: 'Nutzungsbedingungen', features: 'Funktionen',
    presets: 'Schnellvorlagen',
  },
  pt: {
    heroTitle: 'Conversor de texto em manuscrito',
    heroLead: 'Um gerador de letra manuscrita grátis: transforme texto em notas, cartas e folhas de prática manuscritas e baixe um PDF ou PNG.',
    chipFree: 'Grátis', chipNoSignup: 'Sem cadastro', chipNoWatermark: 'Sem marca d’água', chipPrivate: 'Seu texto não é enviado',
    textLabel: 'Seu texto', textPlaceholder: 'Digite ou cole seu texto aqui…',
    exampleText: 'Texto de exemplo', clearText: 'Limpar texto',
    styleTitle: 'Estilo de letra', searchFonts: 'Buscar estilos…',
    inkTitle: 'Tinta', settingsTitle: 'Configurações',
    downloadPDF: 'Baixar PDF', pngAll: 'PNG, todas as páginas', pngThis: 'PNG, esta página',
    print: 'Imprimir', share: 'Compartilhar', fitToWidth: 'Ajustar à largura', pageLabel: 'Página',
    resetSettings: 'Redefinir configurações', eraseData: 'Apagar texto e configurações',
    previewTitle: 'Pré-visualização ao vivo',
    statsFormat: '{chars} caracteres · {words} palavras · {pages} {pageWord}',
    pageWordSingular: 'página', pageWordPlural: 'páginas',
    msgSettingsReset: 'Configurações redefinidas.', msgErased: 'Texto e configurações apagados.',
    msgPreparingPNG: 'Preparando PNG…', msgDownloadedPNG: 'Página {n} baixada como PNG.',
    msgDownloadedPNGs: '{n} arquivos PNG baixados como ZIP.', msgPreparingPDF: 'Criando página PDF {i} de {n}…',
    msgDownloadedPDF: 'handwriting.pdf baixado.',
    msgExportFailed: 'Falha na exportação: {error}. Tente menos páginas ou zoom menor.',
    msgLinkCopied: 'Link copiado para a área de transferência.',
    msgShareFailed: 'Não foi possível compartilhar. Copie o URL manualmente.',
    noteLimit: 'Limite: 20.000 caracteres. Textos maiores vão para páginas extras.',
    noteScript: 'Estas fontes cobrem caracteres latinos. Outros alfabetos usam uma fonte do sistema.',
    about: 'Sobre nós', contact: 'Contato', privacy: 'Privacidade',
    disclaimer: 'Aviso legal', terms: 'Termos de uso', features: 'Recursos',
    presets: 'Predefinições rápidas',
  },
  hi: {
    heroTitle: 'टेक्स्ट से हस्तलिपि कनवर्टर',
    heroLead: 'मुफ़्त हैंडराइटिंग जनरेटर: टाइप किए टेक्स्ट को हाथ से लिखे नोट्स, पत्र और अभ्यास शीट में बदलें, फिर PDF या PNG डाउनलोड करें।',
    chipFree: 'मुफ़्त', chipNoSignup: 'साइन-अप नहीं', chipNoWatermark: 'कोई वॉटरमार्क नहीं', chipPrivate: 'आपका टेक्स्ट अपलोड नहीं होता',
    textLabel: 'आपका टेक्स्ट', textPlaceholder: 'यहाँ टेक्स्ट टाइप करें या पेस्ट करें…',
    exampleText: 'उदाहरण टेक्स्ट', clearText: 'टेक्स्ट मिटाएँ',
    styleTitle: 'लिखावट शैली', searchFonts: 'शैलियाँ खोजें…',
    inkTitle: 'स्याही', settingsTitle: 'सेटिंग्स',
    downloadPDF: 'PDF डाउनलोड करें', pngAll: 'PNG, सभी पृष्ठ', pngThis: 'PNG, यह पृष्ठ',
    print: 'प्रिंट करें', share: 'शेयर करें', fitToWidth: 'चौड़ाई में फिट करें', pageLabel: 'पृष्ठ',
    resetSettings: 'सेटिंग्स रीसेट करें', eraseData: 'टेक्स्ट और सेटिंग्स मिटाएँ',
    previewTitle: 'लाइव पूर्वावलोकन',
    statsFormat: '{chars} अक्षर · {words} शब्द · {pages} {pageWord}',
    pageWordSingular: 'पृष्ठ', pageWordPlural: 'पृष्ठ',
    msgSettingsReset: 'सेटिंग्स रीसेट हो गईं।', msgErased: 'टेक्स्ट और सेटिंग्स मिटा दिए गए।',
    msgPreparingPNG: 'PNG तैयार हो रहा है…', msgDownloadedPNG: 'पृष्ठ {n} PNG के रूप में डाउनलोड हुआ।',
    msgDownloadedPNGs: '{n} PNG फ़ाइलें ZIP के रूप में डाउनलोड हुईं।', msgPreparingPDF: 'PDF पृष्ठ {i} / {n} बन रहा है…',
    msgDownloadedPDF: 'handwriting.pdf डाउनलोड हुआ।',
    msgExportFailed: 'निर्यात विफल: {error}। कम पृष्ठ या कम ज़ूम के साथ पुनः प्रयास करें।',
    msgLinkCopied: 'लिंक क्लिपबोर्ड में कॉपी हो गया।',
    msgShareFailed: 'शेयर नहीं किया जा सका। URL मैन्युअल रूप से कॉपी करें।',
    noteLimit: 'सीमा: 20,000 अक्षर। लंबा टेक्स्ट अतिरिक्त पृष्ठों पर जाता है।',
    noteScript: 'ये फ़ॉन्ट लैटिन अक्षरों को कवर करते हैं। अन्य लिपियाँ सिस्टम फ़ॉन्ट पर जाती हैं।',
    about: 'हमारे बारे में', contact: 'संपर्क', privacy: 'गोपनीयता नीति',
    disclaimer: 'अस्वीकरण', terms: 'उपयोग की शर्तें', features: 'सुविधाएँ',
    presets: 'त्वरित प्रीसेट',
  },
};

let currentLang = 'en';
const originalTitle = typeof document !== 'undefined' ? document.title : '';

export function t(key, params = {}) {
  const table = T[currentLang] || T.en;
  let str = table[key] ?? T.en[key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return str;
}

export function getLanguage() { return currentLang; }

export function setLanguage(lang) {
  currentLang = T[lang] ? lang : 'en';
  document.documentElement.lang = currentLang;
  save(KEY, currentLang);
  applyTranslations();
  const sel = document.getElementById('lang-select');
  if (sel) sel.value = currentLang;
}

function applyTranslations() {
  // [data-i18n] → textContent (or placeholder for form inputs)
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    const value = t(key);
    if (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el.type === 'search' || el.type === 'text'))) {
      el.placeholder = value;
    } else {
      el.textContent = value;
    }
  });
  // [data-i18n-placeholder] → placeholder only (used on the main textarea so
  // the placeholder is translated without ever writing text into the editor)
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  // Keep the English SEO <title> from the HTML; only retitle for other languages.
  if (currentLang !== 'en') document.title = t('heroTitle') + ' — handwrite';
  else if (originalTitle) document.title = originalTitle;
}

export function initLanguage() {
  const saved = load(KEY, null);
  const browser = (navigator.language || 'en').slice(0, 2);
  const initial = T[saved] ? saved : (T[browser] ? browser : 'en');
  currentLang = initial;
  document.documentElement.lang = currentLang;
  const sel = document.getElementById('lang-select');
  if (sel) {
    sel.value = currentLang;
    sel.addEventListener('change', () => setLanguage(sel.value));
  }
  applyTranslations();
}