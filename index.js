import { extension_settings, getContext } from '../../../extensions.js';
import { saveSettingsDebounced, getRequestHeaders } from '../../../../script.js';

/* ============================================================
   TAVERN RPG SUITE — HUB
   ------------------------------------------------------------
   Twelve extensions means twelve trips to "Install extension", and most people
   stop after the first. This is the one URL that offers the rest.

   The catalogue is NOT in this file. It is fetched from the organisation, so a
   new extension appears for everyone who already has the hub — they never have
   to update it. If the network is unavailable the bundled copy is used instead,
   which means the hub still works offline, just with an older list.
   ============================================================ */

const MODULE_NAME = 'rpg_suite_hub';
const CATALOG_URL = 'https://raw.githubusercontent.com/tavern-rpg-suite/.github/main/suite.json';
const LOCAL_CATALOG = 'suite.json';   // shipped fallback, resolved next to this file

const defaultSettings = {
    language: 'en',
    lastSeen: [],       // urls the person has already been shown, so "new" means new to THEM
    dismissed: false,
    // false puts everything in data/<user>/extensions, which is what a single-user
    // install wants and what SillyTavern's own button does by default
    globalInstall: false,
    greeted: false,     // has the first run already happened
    autoUpdate: 'manual',   // 'manual' | 'auto'
    suiteLang: '',          // '' (each extension its own) | 'en' | 'ru' — 1.5.3
    lastCheck: 0        // when the automatic check last ran, so it is not every reload
};

let settings = {};
let catalog = [];
let busy = false;

/* ---------- plumbing ---------- */
function loadSettings() {
    if (!extension_settings[MODULE_NAME]) extension_settings[MODULE_NAME] = {};
    settings = Object.assign({}, defaultSettings, extension_settings[MODULE_NAME]);
    if (!Array.isArray(settings.lastSeen)) settings.lastSeen = [];
}
function save() { extension_settings[MODULE_NAME] = settings; saveSettingsDebounced(); }
function esc(x) { return String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const RU = () => settings.language === 'ru';

const I18N = {
    en: {
        title: 'Tavern RPG Suite',
        intro: 'Everything here works on its own; installed together they talk to each other.',
        lang: 'Language:',
        counts: '{have} of {all} installed',
        stChecking: 'checking…', stReady: 'up to date', stMissing: 'not installed',
        stUpdate: 'update available', stZip: 'installed from a zip', stWorking: 'working…',
        stInstalled: 'installed',
        preset: 'preset — download by hand',
        bInstall: 'Install', bUpdate: 'Update', bOpen: 'Open',
        delTip: 'Remove this extension',
        delAsk: 'Remove {name}?\n\nThe folder is deleted. Its settings stay, so reinstalling later brings your configuration back.',
        delDone: '{name} removed. Reload the page.',
        delFail: 'Could not remove {name} — use the delete button in the Extensions panel.',
        allInstall: 'Install the rest ({n})', allUpdate: 'Update {n}',
        reload: 'Reload SillyTavern',
        done: 'Done. Reload the page.',
        failone: 'Could not install {name} — try its page.',
        failoneFolder: 'Could not install {name}. A folder called "{folder}" is probably still there — delete it by hand and try again.',
        failoneWhy: 'Could not install {name}. The server said: {why}',
        delFailWhy: 'Could not remove {name}. The server said: {why}',
        failupd: 'Could not update {name}.',
        zipHint: 'Installed from a zip, so there is no repository to update from. Reinstall it here and updating will work.',
        allset: 'Everything is installed and up to date.',
        coreDone: 'Core installed. Reload the page.',
        coreFail: 'Could not install the core automatically — use its Install button below.',
        needgit: 'Installing needs git on the machine running SillyTavern.',
        offline: 'Showing the list bundled with the hub.',
        updMode: 'Updates:', updManual: 'Ask me', updAuto: 'Automatic',
        globalLbl: 'Install for all users',
        globalHint: 'Only for multi-user setups. Off installs into your own user folder.',
        connTitle: 'Shared connection',
        connHint: 'One key for the whole suite. Every extension uses this unless you have given it its own — and any of them still can, this is the fallback, not a rule.',
        connUrl: 'Endpoint', connKey: 'API key', connModel: 'Model',
        connShared: 'shared', connSharedUrl: 'shared endpoint',
        connUseShared: 'use shared',
        connNowShared: '{name} now uses the shared connection.',
        connSummary: '{shared} shared · {own} own',
        connNone: 'No suite extensions have loaded yet.',
        connLocal: 'That looks like a local backend — no key is needed, and /v1 is added for you.',
        connKeyLocal: 'not needed for a local backend',
        connLocalFilled: 'Local endpoint: the key field was filled with a placeholder, since local servers ignore it. Replace it if yours does not.',
        connMode: 'Model', connModeOwn: 'My own (endpoint and key)', connModeTavern: 'Tavern\'s model — as in the chat',
        kTavern: 'As in the chat — Tavern\'s connection', kLocal: 'A local model (KoboldCpp, Ollama, LM Studio…)', kOnline: 'An online service (address and key)', kProfile: 'A Tavern connection profile…',
        kProfileLbl: 'Profile', findBtn: 'Find a running one', finding: 'Looking on this computer…', findNone: 'Nothing is running at the usual addresses. Start the model, or type its address below.',
        findOk: 'Connected: {name} · {model}. No key needed.', findPick: 'Found — choose one:', modelsBtn: 'Models', modelsNone: 'The list of models did not come: {err}', modelsOk: 'Models: {n} — pick one in the field.',
        connUrlLocal: 'Address (if nothing was found)',
        suiteLang: 'Language of the whole suite', suiteLangOwn: 'Each its own', suiteLangTip: 'Sets the «Language» of every installed extension at once — the same lists as in their own settings.', suiteLangDone: 'Language set in {n} extensions', swTitle: 'Switched on', swOn: 'On', swOff: 'Off', swTip: 'Turns the extension on or off — the same switch as in its own settings.', swLater: '{name}: its settings are not open yet — the change takes effect after a reload.',
        connModeProfiles: 'Connection profiles',
        connVia: 'The suite writes through Tavern\'s connection: {what}. Nothing to fill in, and the key stays in Tavern.',
        connViaProfile: 'The suite writes through the profile «{what}» — the chat stays on its own model.',
        connProfileGone: 'That connection profile is gone — choose another.',
        connTip: 'Tip: a small or local model for the suite is many times cheaper.',
        connNoTavern: 'Tavern is not connected to a model yet.',
        embTitle: 'Embeddings', embHint: 'For memory search by meaning in the Diary and the Codex. Filled once here — they use it unless they have their own.',
        embTest: 'Test', embOk: 'Embeddings work — {model}, {dim} dimensions.', embFail: 'Embeddings do not work: {err}', embNeed: 'Fill in the address and the model first.',
        embOn: 'vector search on', embOff: 'vector search off — switch it on in its panel', embOwnAddr: 'its own address', embFromHub: 'from here', embFromConn: 'the connection above',
        imgTitle: 'Pictures', imgHint: 'One cloud and one local ComfyUI for the whole suite. Tick who draws with which; nothing ticked — the extension keeps its own settings. Style, size, checkpoint and LoRAs stay in each extension.',
        imgCloud: 'Cloud', imgLocal: 'ComfyUI', imgType: 'Type', imgTypeAuto: 'Detect automatically', imgTypeOpenai: 'OpenAI images (/images/generations)', imgTypeOr: 'OpenRouter (nano-banana, grok)',
        imgLocalUrl: 'ComfyUI address', imgTest: 'Test', imgLocalOk: 'ComfyUI answers — {n} checkpoints.', imgLocalFail: 'ComfyUI does not answer: {err}. Is it running with --enable-cors-header?',
        imgWho: 'Who draws with what', imgOwn: 'own settings', imgNoComfy: 'has no ComfyUI', imgLensCg: 'also the CG of Living Scene', imgNeedCloud: 'Fill in the cloud\'s address and model first.', imgNeedLocal: 'Fill in the ComfyUI address first.'
    },
    ru: {
        title: 'Tavern RPG Suite',
        intro: 'Всё здесь работает по отдельности; вместе они разговаривают друг с другом.',
        lang: 'Язык:',
        counts: 'установлено {have} из {all}',
        stChecking: 'проверяю…', stReady: 'свежее', stMissing: 'не установлено',
        stUpdate: 'есть обновление', stZip: 'из архива', stWorking: 'работаю…',
        stInstalled: 'установлено',
        preset: 'пресет — скачать вручную',
        bInstall: 'Поставить', bUpdate: 'Обновить', bOpen: 'Открыть',
        delTip: 'Удалить это расширение',
        delAsk: 'Удалить {name}?\n\nПапка будет удалена. Настройки останутся — поставишь заново, и твоя конфигурация вернётся.',
        delDone: '{name} удалено. Перезагрузи страницу.',
        delFail: 'Не удалось удалить {name} — воспользуйся кнопкой удаления в панели Extensions.',
        allInstall: 'Поставить остальное ({n})', allUpdate: 'Обновить {n}',
        reload: 'Перезагрузить таверну',
        done: 'Готово. Перезагрузи страницу.',
        failone: 'Не удалось поставить {name} — загляни на страницу.',
        failoneFolder: 'Не удалось поставить {name}. Скорее всего, папка «{folder}» всё ещё на месте — удали её вручную и попробуй снова.',
        failoneWhy: 'Не удалось поставить {name}. Сервер ответил: {why}',
        delFailWhy: 'Не удалось удалить {name}. Сервер ответил: {why}',
        failupd: 'Не удалось обновить {name}.',
        zipHint: 'Поставлено из архива — обновлять неоткуда. Переустанови здесь, и обновление заработает.',
        allset: 'Всё установлено и свежее.',
        coreDone: 'Ядро установлено. Перезагрузи страницу.',
        coreFail: 'Не удалось поставить ядро само — нажми «Поставить» в его строке.',
        needgit: 'Для установки нужен git на машине с таверной.',
        offline: 'Показываю список, вшитый в хаб.',
        updMode: 'Обновления:', updManual: 'Спрашивать', updAuto: 'Автоматически',
        globalLbl: 'Ставить для всех пользователей',
        globalHint: 'Только для многопользовательского режима. Выключено — ставит в твою папку.',
        connTitle: 'Общее подключение',
        connHint: 'Один ключ на весь набор. Все расширения берут его отсюда, если им не задали своё — а задать своё по-прежнему можно любому, это запасной вариант, а не правило.',
        connUrl: 'Адрес', connKey: 'Ключ', connModel: 'Модель',
        connShared: 'общее', connSharedUrl: 'общий адрес',
        connUseShared: 'на общее',
        connNowShared: '{name} переведено на общее подключение.',
        connSummary: '{shared} на общем · {own} со своим',
        connNone: 'Расширения набора ещё не загрузились.',
        connLocal: 'Похоже на локальный бэкенд — ключ не нужен, /v1 допишется само.',
        connKeyLocal: 'для локального бэкенда не нужен',
        connLocalFilled: 'Локальный адрес: ключ заполнен заглушкой — локальные серверы его игнорируют. Замени, если твой не игнорирует.',
        connMode: 'Модель', connModeOwn: 'Своя (адрес и ключ)', connModeTavern: 'Модель таверны — как в чате',
        kTavern: 'Как в чате — подключение таверны', kLocal: 'Локальная модель (KoboldCpp, Ollama, LM Studio…)', kOnline: 'Онлайн-сервис (адрес и ключ)', kProfile: 'Профиль подключения таверны…',
        kProfileLbl: 'Профиль', findBtn: 'Найти запущенную', finding: 'Ищу на этом компьютере…', findNone: 'На обычных адресах ничего не запущено. Запусти модель или впиши её адрес ниже.',
        findOk: 'Подключено: {name} · {model}. Ключ не нужен.', findPick: 'Нашлось — выбери:', modelsBtn: 'Модели', modelsNone: 'Список моделей не пришёл: {err}', modelsOk: 'Моделей: {n} — выбери в поле.',
        connUrlLocal: 'Адрес (если не нашлось)',
        suiteLang: 'Язык всего комплекта', suiteLangOwn: 'Свой у каждого', suiteLangTip: 'Ставит «Язык» во всех установленных расширениях сразу — те же списки, что в их настройках.', suiteLangDone: 'Язык поставлен в расширениях: {n}', swTitle: 'Включены', swOn: 'Вкл', swOff: 'Выкл', swTip: 'Включает или выключает расширение — тот же переключатель, что в его настройках.', swLater: '{name}: его настройки ещё не открыты — изменение заработает после перезагрузки.',
        connModeProfiles: 'Профили подключений',
        connVia: 'Набор пишет через подключение таверны: {what}. Заполнять ничего не нужно, ключ остаётся в таверне.',
        connViaProfile: 'Набор пишет через профиль «{what}» — чат остаётся на своей модели.',
        connProfileGone: 'Этого профиля подключения больше нет — выбери другой.',
        connTip: 'Совет: маленькая или локальная модель для набора в разы дешевле.',
        connNoTavern: 'Таверна ещё не подключена к модели.',
        embTitle: 'Эмбеддинги', embHint: 'Для поиска по смыслу в памяти Дневника и Кодекса. Заполни один раз здесь — они возьмут отсюда, если у них не задано своё.',
        embTest: 'Проверить', embOk: 'Эмбеддинги работают — {model}, {dim} измерений.', embFail: 'Эмбеддинги не работают: {err}', embNeed: 'Сначала заполни адрес и модель.',
        embOn: 'поиск по смыслу включён', embOff: 'поиск по смыслу выключен — включается в его панели', embOwnAddr: 'свой адрес', embFromHub: 'отсюда', embFromConn: 'подключение выше',
        imgTitle: 'Картинки', imgHint: 'Одно облако и один локальный ComfyUI на весь набор. Отметь, кто чем рисует; ничего не отмечено — расширение рисует по своим настройкам. Стиль, размер, чекпойнт и лоры остаются в каждом расширении.',
        imgCloud: 'Облако', imgLocal: 'ComfyUI', imgType: 'Тип', imgTypeAuto: 'Определить автоматически', imgTypeOpenai: 'OpenAI — картинки (/images/generations)', imgTypeOr: 'OpenRouter (nano-banana, grok)',
        imgLocalUrl: 'Адрес ComfyUI', imgTest: 'Проверить', imgLocalOk: 'ComfyUI на связи — чекпойнтов: {n}.', imgLocalFail: 'ComfyUI не отвечает: {err}. Он запущен с --enable-cors-header?',
        imgWho: 'Кто чем рисует', imgOwn: 'свои настройки', imgNoComfy: 'без ComfyUI', imgLensCg: 'и CG Живой сцены', imgNeedCloud: 'Сначала заполни адрес и модель облака.', imgNeedLocal: 'Сначала заполни адрес ComfyUI.'
    }
};
function t(k, v) {
    let s = (I18N[RU() ? 'ru' : 'en'] || I18N.en)[k] || k;
    if (v) for (const x of Object.keys(v)) s = s.replace(new RegExp('\\{' + x + '\\}', 'g'), v[x]);
    return s;
}

/* ---------- is it already here? ----------
   Asked of extension_settings rather than of SillyTavern's extension list: every
   module in the suite writes its own settings key on first load, and that key is
   stable across renames of the folder. */
/* Deriving the folder from the URL was wrong: SillyTavern names it after the repo
   only when IT did the cloning. Anything installed from a zip keeps whatever the zip
   called it — "RPG Map & Locations Engine" with spaces, not "RPG-Map-Locations-Engine"
   — and git then looks for a folder that is not there. So the real names are asked
   for, and matched loosely enough to survive spaces, dashes and ampersands. */
let installedFolders = null;

async function loadFolders() {
    // GET, not POST. This was asked for with the wrong method, so the list came back
    // empty every time; the folder name then fell back to the one in the URL, and
    // deleting "RPG Game Companion" went looking for "RPG-Game-Companion" and found
    // nothing. Everything downstream of this was guessing.
    try {
        const r = await fetch('/api/extensions/discover', { headers: getRequestHeaders() });
        if (r.ok) {
            const d = await r.json();
            const list = Array.isArray(d) ? d : (d?.extensions || []);
            // Names come back as "third-party/RPG-Phone". Everything that takes an
            // extensionName wants the bare folder — a slash in it is mangled by the
            // server's filename sanitiser, which is why deleting and version checks
            // both failed while installing worked (that one takes a URL).
            const rows = list.map(x => {
                const full = (typeof x === 'string') ? x : (x?.name || x?.path || '');
                return { full, name: String(full).replace(/^.*[\/\\]/, ''), type: (typeof x === 'object' && x?.type) || null };
            }).filter(x => x.name);
            if (rows.length) { installedFolders = rows; return; }
        }
    } catch (e) { console.warn('[Suite Hub] discover failed:', e); }
    try {
        const ctx = getContext();
        const names = ctx?.extensionNames || ctx?.extensions;
        if (Array.isArray(names) && names.length) {
            installedFolders = names.map(n => ({ full: String(n), name: String(n).replace(/^.*[\/\\]/, ''), type: null }));
            return;
        }
    } catch (e) { }
    installedFolders = [];
}

// The list also says whether a folder is the user's own or shared, which is exactly
// what install, update and delete need — better than making the person tick a box
// and hoping they picked the same one as last time.
function entryFor(url) {
    const repo = norm(String(url || '').replace(/\/+$/, '').split('/').pop().replace(/\.git$/, ''));
    if (!installedFolders || !installedFolders.length) return null;
    return installedFolders.find(f => norm(f.name) === repo)
        || (repo.length >= 6 ? installedFolders.find(f => norm(f.name).startsWith(repo)) : null)
        || null;
}
function isGlobalFor(url) {
    const e = entryFor(url);
    if (e && e.type) return String(e.type).toLowerCase() === 'global';
    return !!settings.globalInstall;
}

const norm = (x) => String(x || '').toLowerCase().replace(/^third-party[\/\\]/, '').replace(/[^a-z0-9]/g, '');

function folderOf(url) {
    const repo = String(url || '').replace(/\/+$/, '').split('/').pop().replace(/\.git$/, '');
    if (!installedFolders || !installedFolders.length) return repo;
    const want = norm(repo);
    // exact, then "the folder starts with the repo name" (RPG-Status-Bar-Bonds for
    // RPG-Status-Bar), then the other way round.
    // Only exact, or a folder that EXTENDS the repo name (RPG-Status-Bar-Bonds for
    // RPG-Status-Bar). The reverse direction used to be allowed too, and that is what
    // made a deleted extension look installed: "rpgphone".startsWith("rpg") is true,
    // so any short folder name claimed everything that began with it.
    const e = entryFor(url);
    return e ? e.name : repo;
}

function folderKnown(url) {
    const repo = String(url || '').replace(/\/+$/, '').split('/').pop().replace(/\.git$/, '');
    return !!(installedFolders && installedFolders.length && folderOf(url) !== repo)
        || !!(installedFolders || []).some(f => norm(f) === norm(repo));
}

function isInstalled(item) {
    if (!item || !item.url || item.preset) return false;
    // The folder on disk is the only honest answer. Settings were the first attempt
    // and they lie: deleting an extension leaves its settings key behind for ever,
    // so a removed extension went on reporting itself as installed.
    if (installedFolders && installedFolders.length) {
        const repo = norm(String(item.url).replace(/\/+$/, '').split('/').pop().replace(/\.git$/, ''));
        return !!entryFor(item.url);
    }
    // Only while the folder list is unavailable: better than claiming nothing is there.
    try { return !!(item.key && extension_settings[item.key]); } catch (e) { return false; }
}

/* ---------- the catalogue ---------- */
// Only the suite's own repositories can be installed from here: if the catalogue were ever
// tampered with, it still could not offer a stranger's code or a javascript: link.
const SUITE_REPO = /^https:\/\/github\.com\/tavern-rpg-suite\/[A-Za-z0-9._-]+\/?$/;
function ownOnly(list) { return (Array.isArray(list) ? list : []).filter(x => x && typeof x.url === 'string' && SUITE_REPO.test(x.url)); }
async function fetchCatalog() {
    try {
        const r = await fetch(CATALOG_URL + '?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const d = await r.json();
        if (Array.isArray(d?.extensions) && ownOnly(d.extensions).length) return { list: ownOnly(d.extensions), remote: true };
        throw new Error('empty catalogue');
    } catch (e) {
        console.warn('[Suite Hub] remote catalogue unavailable:', e);
        try {
            const url = new URL(LOCAL_CATALOG, import.meta.url).href;
            const r = await fetch(url);
            const d = await r.json();
            return { list: ownOnly(d.extensions), remote: false };
        } catch (e2) {
            console.error('[Suite Hub] bundled catalogue unreadable:', e2);
            return { list: [], remote: false };
        }
    }
}

/* ---------- updating ----------
   SillyTavern clones a repo into a folder named after it, so the folder can be
   derived from the URL rather than guessed. If the endpoint is missing or shaped
   differently in someone's build, we say so plainly and point at the built-in
   update button instead of failing silently. */
/* The server explains itself in the response body — "already exists", "not a valid
   git repository", "admin only" — and that text used to be swallowed into a generic
   message. It is now put in front of the person, because every time something here
   broke, the answer was already in that string. */
async function serverSays(res) {
    let detail = '';
    try {
        const txt = await res.text();
        try { const j = JSON.parse(txt); detail = j.error || j.message || txt; }
        catch (e) { detail = txt; }
    } catch (e) { }
    return String(detail || '').replace(/<[^>]*>/g, ' ').trim().slice(0, 300);
}

async function installOne(url) {
    const res = await fetch('/api/extensions/install', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({ url, global: !!settings.globalInstall })
    });
    if (!res.ok) {
        const detail = await serverSays(res);
        console.error('[Suite Hub] install refused:', res.status, detail, '| url:', url, '| global:', !!settings.globalInstall);
        const err = new Error(`HTTP ${res.status}${detail ? ': ' + detail : ''}`);
        err.status = res.status; err.detail = detail;
        throw err;
    }
    return true;
}

async function updateOne(url) {
    const res = await fetch('/api/extensions/update', {
        method: 'POST',
        headers: getRequestHeaders(),
        // Where it actually lives, as reported by SillyTavern — not where the box in
        // the settings says new installs should go.
        body: JSON.stringify({ extensionName: folderOf(url), global: isGlobalFor(url) })
    });
    if (!res.ok) {
        let detail = '';
        try { detail = await res.text(); } catch (e) { }
        throw new Error(`HTTP ${res.status} ${detail}`.trim());
    }
    let out = {};
    try { out = await res.json(); } catch (e) { }
    return out;   // { isUpToDate, shortCommitHash, ... } on builds that report it
}

/* ============================================================
   THE SHARED CONNECTION
   Every extension in the suite already borrows a key it does not have: if its own
   fields are empty it reads them from Tavern RPG Engine. That made one profile out
   of fifteen, but it was invisible — to see who was using what you had to open
   fifteen panels.

   This edits that one source directly, and lists who follows it and who does not.
   Nothing is written into another extension's settings behind your back: the only
   button that touches them is "use the shared one", and it only clears fields.
   ============================================================ */
const SHARED_SOURCE = 'tavern_rpg_engine';

/* Not a secret and not pretending to be one: local backends accept anything here, and
   a recognisable word beats the "sk-..." someone would otherwise invent. */
const LOCAL_KEY = 'local';

// key: the settings key each extension writes; label: what to call it in the list.
// Taken from KEY_SOURCES and the catalogue, so a new extension only has to be added
// to suite.json to appear here.
const CONN_KEYS = {
    tavern_rpg_engine: 'Tavern RPG Engine',
    rpg_map_engine: 'RPG Map & Locations',
    rpg_diary: 'RPG Diary',
    rpg_vitals: 'RPG Vitals',
    rpg_equipment: 'RPG Equipment',
    rpg_vendors: 'RPG Vendors',
    rpg_status_bar: 'RPG Status Bar & Bonds',
    tavern_bonds_engine: 'Bonds engine',
    rpg_info_box: 'RPG Scene Card',
    dual_model_thoughts: 'Dual-Model Thoughts',
    rpg_game_companion: 'RPG Game Companion',
    character_lens: 'Character Lens',
    tavern_doors: 'Tavern Doors',
    rpg_codex: 'RPG Codex',
    rpg_phone: 'RPG Phone',
    rpg_living_scene: 'RPG Living Scene',
    rpg_dungeons: 'RPG Dungeons'
};

function shared() {
    if (!extension_settings[SHARED_SOURCE]) extension_settings[SHARED_SOURCE] = {};
    return extension_settings[SHARED_SOURCE];
}

function isLocalUrl(url) {
    const u = String(url || '').toLowerCase();
    if (!u) return false;
    return /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal)([:/]|$)/.test(u)
        || /:(5001|5000|8080|8000|1234|11434|5002)(\/|$)/.test(u)
        || /192\.168\.|10\.\d+\.|172\.(1[6-9]|2\d|3[01])\./.test(u);
}

/* An extension follows the shared profile when it has nothing of its own to use.
   The borrowing code requires BOTH a key and a model before it will use its own —
   except that a local backend has no key to give. Demanding one there means typing
   a fake value into every panel purely to be counted as configured, so a local
   endpoint plus a model is treated as a complete profile in its own right. */
function connStateOf(key) {
    const x = extension_settings[key];
    if (!x) return { present: false };
    const local = isLocalUrl(x.baseUrl);
    const own = !!(x.model && (x.apiKey || local));
    return { present: true, own, local, model: x.model || '', url: x.baseUrl || '' };
}

function connRows() {
    return Object.keys(CONN_KEYS)
        .filter(k => k !== SHARED_SOURCE && extension_settings[k])
        .map(k => ({ key: k, name: CONN_KEYS[k], ...connStateOf(k) }));
}

function useSharedFor(key) {
    const x = extension_settings[key];
    if (!x) return;
    // Cleared, not deleted: the fields stay so the panel still renders them, and the
    // borrowing code treats empty as "ask the shared profile".
    x.apiKey = '';
    x.model = '';
    x.baseUrl = '';
    saveSettingsDebounced();
    renderConn();
    toastr.info(t('connNowShared', { name: CONN_KEYS[key] || key }));
}

/* Local servers ignore the key, but every extension in the suite borrows the shared
   profile with the rule `apiKey && model` and skips a keyless one — then reports
   "no API key", or falls through to a sibling whose key belongs to a different
   provider and comes back with a 401. So the placeholder is written into the profile
   itself, whenever it is touched, rather than only when the URL field changes.
   Returns 'filled' when it just added the placeholder, so the caller can say so. */
function normalizeShared() {
    try {
        const s = shared();
        if (!s) return null;
        const key = String(s.apiKey || '').trim();
        if (isLocalUrl(s.baseUrl)) {
            if (!key) { s.apiKey = LOCAL_KEY; saveSettingsDebounced(); return 'filled'; }
        } else if (key === LOCAL_KEY) {
            // moved to a remote host: the placeholder would go out as a real key
            s.apiKey = '';
            saveSettingsDebounced();
            return 'cleared';
        }
        return null;
    } catch (e) { return null; }
}

/* ============================================================
   THROUGH TAVERN'S OWN CONNECTION (1.2.0)
   Every extension borrows the shared profile above and sends an OpenAI-shaped request to
   «{endpoint}/chat/completions». Choosing «Tavern's model» or a connection profile writes a
   placeholder endpoint into that profile, and the requests sent there are answered here,
   through Tavern itself — so not one of the fifteen extensions had to change, and the key never
   leaves Tavern. The endpoint is not a real host (.invalid can never resolve): nothing is sent to it.
   What is not a chat request (pictures, embeddings, model lists) goes to the profile that was
   there before, with its own key, exactly as it did — or is refused, said in words.
   ============================================================ */
const VIA_URL = 'https://tavern-suite.invalid/v1';
const VIA_KEY = 'tavern';
function viaMode() {
    const s = shared();
    const m = String(s.mode || 'own');
    // the endpoint was changed by hand somewhere (Engine's own panel): that is a profile of one's own again
    if (m !== 'own' && String(s.baseUrl || '').replace(/\/+$/, '') !== VIA_URL) return 'own';
    return m;
}
function connProfiles() {
    try {
        const ctx = getContext();
        if ((ctx.extensionSettings.disabledExtensions || []).includes('connection-manager')) return [];
        const list = ctx.extensionSettings.connectionManager && ctx.extensionSettings.connectionManager.profiles;
        return Array.isArray(list) ? list.filter(p => p && p.id) : [];
    } catch (e) { return []; }
}
function setViaMode(mode) {
    const s = shared();
    const was = viaMode();
    if (mode === was) return;
    if (was === 'own') s.own = { baseUrl: s.baseUrl || '', apiKey: s.apiKey || '', model: s.model || '' };   // kept, to come back to
    if (mode === 'own') {
        const o = s.own || {};
        s.baseUrl = o.baseUrl || ''; s.apiKey = o.apiKey || ''; s.model = o.model || '';
        s.mode = 'own';
    } else {
        s.mode = mode; s.baseUrl = VIA_URL; s.apiKey = VIA_KEY; s.model = mode === 'tavern' ? 'tavern' : 'profile';
    }
    saveSettingsDebounced();
    try { window.dispatchEvent(new CustomEvent('rpg:hub-conn')); } catch (e) { /* nobody listening */ }
    bindConn();
}
function tavernWhat() {
    try {
        const ctx = getContext();
        if (ctx.mainApi === 'openai') {
            const src = ctx.chatCompletionSettings && ctx.chatCompletionSettings.chat_completion_source || '';
            const model = typeof ctx.getChatCompletionModel === 'function' ? ctx.getChatCompletionModel() : '';
            return [src, model].filter(Boolean).join(' · ');
        }
        if (ctx.mainApi === 'textgenerationwebui') return (ctx.textCompletionSettings && ctx.textCompletionSettings.type) || 'Text Completion';
        return ctx.mainApi || '';
    } catch (e) { return ''; }
}
function normBase(url) {
    let u = String(url || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (!/\/v\d+($|\/)/i.test(u)) u += '/v1';
    return u;
}
function viaReply(status, obj) { return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } }); }
let rawLine = Promise.resolve();   // Tavern's raw generation changes its answer length for a moment: one at a time
async function viaChat(messages, maxTokens, signal) {
    const ctx = getContext();
    const mode = String(shared().mode || 'tavern');
    const msgs = (Array.isArray(messages) ? messages : []).map(m => ({ role: String(m && m.role || 'user'), content: typeof (m && m.content) === 'string' ? m.content : (Array.isArray(m && m.content) ? m.content.map(x => x && x.text || '').join('') : String(m && m.content || '')) }));
    if (mode.startsWith('profile:')) {
        const id = mode.slice(8);
        if (!connProfiles().some(p => p.id === id)) throw new Error(t('connProfileGone'));
        const r = await ctx.ConnectionManagerRequestService.sendRequest(id, msgs, maxTokens || 1024, { stream: false, signal, extractData: true, includePreset: true, includeInstruct: true });
        return String(r && (r.content ?? r) || '');
    }
    if (ctx.mainApi === 'openai') {
        const o = ctx.chatCompletionSettings || {};
        const req = { stream: false, messages: msgs, model: ctx.getChatCompletionModel(), chat_completion_source: o.chat_completion_source, max_tokens: maxTokens || o.openai_max_tokens, temperature: o.temp_openai, reverse_proxy: o.reverse_proxy, proxy_password: o.proxy_password };
        for (const f of ['custom_url', 'vertexai_region', 'zai_endpoint', 'siliconflow_endpoint', 'minimax_endpoint', 'pollinations_endpoint']) if (o[f]) req[f] = o[f];
        const r = await ctx.ChatCompletionService.processRequest(req, {}, true, signal);
        return String(r && (r.content ?? '') || '');
    }
    if (!ctx.mainApi) throw new Error(t('connNoTavern'));
    // Text Completion (KoboldCpp, LM Studio, Ollama, oobabooga…), Kobold, NovelAI, Horde: Tavern builds the request
    // itself, with its own instruct template and sampler — one at a time, see rawLine
    const run = rawLine.then(async () => {
        const data = await ctx.generateRawData({ prompt: msgs, responseLength: maxTokens || null });
        return String(ctx.extractMessageFromData(data, ctx.mainApi) || '');
    });
    rawLine = run.catch(() => { });
    if (!signal) return run;
    return Promise.race([run, new Promise((_, no) => { if (signal.aborted) no(new DOMException('Aborted', 'AbortError')); signal.addEventListener('abort', () => no(new DOMException('Aborted', 'AbortError')), { once: true }); })]);
}
async function viaFetch(orig, url, init) {
    const path = url.slice(VIA_URL.length).split('?')[0];
    const signal = init && init.signal;
    if (path === '/chat/completions' || path === '/completions') {
        let body = {};
        try { body = JSON.parse(init && typeof init.body === 'string' ? init.body : '{}'); } catch (e) { body = {}; }
        const messages = Array.isArray(body.messages) ? body.messages : [{ role: 'user', content: String(body.prompt || '') }];
        const max = Number(body.max_tokens || body.max_completion_tokens) || 0;
        try {
            // (1.5.2) a busy local model behind Tavern's connection is asked again, like one reached directly
            let text;
            for (let i = 0; ; i++) {
                try { text = await viaChat(messages, max > 0 ? Math.min(max, 16000) : 0, signal); break; }
                catch (e) {
                    const why = String((e && (e.message || (e.error && e.error.message) || e.status)) || e || '');
                    if ((e && e.name === 'AbortError') || i >= BUSY_WAITS.length || !/\b503\b|busy|overloaded/i.test(why)) throw e;
                    await new Promise((ok, no) => {
                        const stop = () => { clearTimeout(tm); no(new DOMException('Aborted', 'AbortError')); };
                        const tm = setTimeout(() => { signal?.removeEventListener?.('abort', stop); ok(); }, BUSY_WAITS[i]);
                        if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); }
                    });
                }
            }
            return viaReply(200, { id: 'tavern-suite', object: 'chat.completion', model: 'tavern', choices: [{ index: 0, message: { role: 'assistant', content: text }, text, finish_reason: 'stop' }] });
        } catch (e) {
            if (e && e.name === 'AbortError') throw e;
            console.warn('[Suite Hub] through Tavern:', e && (e.message || e.error || e));
            return viaReply(502, { error: { message: String(e && (e.message || (e.error && e.error.message)) || 'Tavern could not answer') } });
        }
    }
    // embeddings filled in the hub: to that address, with that key
    const he = shared().embed || {};
    if (path === '/embeddings' && normBase(he.url) && normBase(he.url) !== VIA_URL) {
        const h = new Headers((init && init.headers) || {});
        h.set('Authorization', 'Bearer ' + (String(he.key || '').trim() || (isLocalUrl(he.url) ? LOCAL_KEY : '')));
        return orig(normBase(he.url) + path, Object.assign({}, init, { headers: h }));
    }
    // not a chat request: the profile that was there before, with its own key — to its own address only
    const o = shared().own || {};
    const base = normBase(o.baseUrl);
    if (!base || base.replace(/\/+$/, '') === VIA_URL) return viaReply(501, { error: { message: 'Tavern\'s model answers chat requests only — give pictures and embeddings their own endpoint.' } });
    const h = new Headers((init && init.headers) || {});
    if (o.apiKey) h.set('Authorization', 'Bearer ' + String(o.apiKey).trim()); else h.delete('Authorization');
    return orig(base + path + (url.includes('?') ? url.slice(url.indexOf('?')) : ''), Object.assign({}, init, { headers: h }));
}
/* (1.4.1) ONE LANE TO A LOCAL MODEL. KoboldCpp and the like write one answer at a time and answer «503 busy» to
   anything asked meanwhile. The suite's extensions ask on their own — the Phone writes by itself, the Diary sums
   up, the Status Bar reads — and when two met, one was lost. A request from this page to a local model's
   /chat/completions or /completions now waits for the one before it. Remote services are not touched; a request
   cancelled while it waits leaves the lane at once.
   (1.4.2) It no longer waits for the tavern's own reply: extensions that read the reply as it arrives are
   awaited by the tavern before the reply is shown, so waiting for the reply to finish waited for itself — the
   reply never reached the chat and the generation spun forever. */
let localLane = Promise.resolve();
const SUITE_JS = /\/(?:third-party\/)?((?:RPG|Tavern)(?:[- ]|%20)[^/\\:?#()'"\r\n]{1,80}|Dual(?:[- ]|%20)Model(?:[- ]|%20)Thoughts|Character(?:[- ]|%20)Lens)\/[\w./-]+\.js/;
function normSuiteId(raw) {
    let s = String(raw || '');
    try { s = decodeURIComponent(s); } catch (e) { }
    return s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function suiteCaller() {
    for (const line of String(new Error().stack || '').split('\n')) {
        // the Hub's own wrapper is not the caller; the Hub's own requests (its tests, its model list) still are the Hub's
        if (/suite-core\.js|suiteCaller|rsuiteFetch/.test(line)) continue;
        const m = line.match(SUITE_JS);
        if (m) return normSuiteId(m[1]);
    }
    return null;
}
function laneFor(url) {
    if (!/\/(chat\/)?completions(\?|$)|\/api\/v1\/generate(\?|$)/.test(url)) return false;
    return isLocalUrl(url) && !/^\//.test(url);
}
function viaLane(run, signal) {
    const aborted = () => new DOMException('Aborted', 'AbortError');
    let release; const done = new Promise(r => { release = r; });
    const before = localLane;
    localLane = done;
    return before.then(async () => {
        if (signal && signal.aborted) { release(); throw aborted(); }
        // a request that never comes back must not hold the lane for good: after 6 minutes the next one goes
        const bell = setTimeout(release, 360000);
        try { return await run(); } finally { clearTimeout(bell); release(); }
    });
}
/* (1.5.2) «503 busy» from a local model — the tavern's own reply is being written on the same server, which this
   page cannot see — is asked again after a pause (2, 4, 8, then 15 s; a «Retry-After» of up to 20 s is heeded),
   for about a minute in all, while the lane stays held. Only a request that can be sent again as it was: an
   address with a text body. A cancel ends the waiting at once. After the last try the 503 goes to the caller. */
const BUSY_WAITS = [2000, 4000, 8000, 15000, 15000, 15000];
async function busyRetry(send, input, init, signal) {
    const again = (typeof input === 'string' || input instanceof URL) && (!init || init.body == null || typeof init.body === 'string');
    for (let i = 0; ; i++) {
        const res = await send(again && i < BUSY_WAITS.length);
        if (res.status !== 503 || !again || i >= BUSY_WAITS.length) return res;
        const ra = parseFloat(res.headers.get('Retry-After'));
        const ms = ra > 0 ? Math.min(ra * 1000, 20000) : BUSY_WAITS[i];
        try { res.body?.cancel(); } catch (e) { /* nothing to free */ }
        await new Promise((ok, no) => {
            const tm = setTimeout(() => { signal?.removeEventListener?.('abort', stop); ok(); }, ms);
            const stop = () => { clearTimeout(tm); no(new DOMException('Aborted', 'AbortError')); };
            if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); }
        });
    }
}
(function installVia() {
    if (window.__rsuiteVia) return;
    const orig = window.fetch.bind(window);
    window.__rsuiteVia = true;
    window.fetch = function rsuiteFetch(input, init) {
        const url = typeof input === 'string' ? input : (input && input.url) || String(input || '');
        if (url.startsWith(VIA_URL + '/') || url === VIA_URL) {
            // what goes on from here goes under the name of the extension that asked, not the Hub's
            const asker = suiteCaller() || '';
            const plain = (a, b, canRepeat) => {
                window.__rsuiteCaller = asker; window.__rsuiteRetry = !!canRepeat;
                try { return orig(a, b); } finally { delete window.__rsuiteCaller; delete window.__rsuiteRetry; }
            };
            // sent on to a local model: in the same one line, asked again while it is busy
            const send = (a, b) => laneFor(String(a)) ? viaLane(() => busyRetry(c => plain(a, b, c), a, b, b && b.signal), b && b.signal) : plain(a, b);
            if (input && typeof input !== 'string' && !(input instanceof URL) && !init && typeof input.clone === 'function')
                return input.clone().text().then(body => viaFetch(send, url, { method: input.method, headers: input.headers, signal: input.signal, body }));
            return viaFetch(send, url, init || {});
        }
        if (laneFor(url)) {
            // (1.5.1) who asked is known only now, before the wait: the suite's queue and its «what is thinking»
            // plate are told while the request goes out, so they show the extension and not the Hub
            const who = suiteCaller();
            const signal = (init && init.signal) || (input && input.signal);
            const send = canRepeat => {
                window.__rsuiteCaller = who || '';
                window.__rsuiteRetry = !!canRepeat;   // the suite's plate shows no failure for a «busy» that is asked again
                try { return orig(input, init); } finally { delete window.__rsuiteCaller; delete window.__rsuiteRetry; }
            };
            return viaLane(() => busyRetry(send, input, init, signal), signal);
        }
        // anything else passes through, under the name of whoever asked (the Hub's wrapper is no caller of its own)
        window.__rsuiteCaller = suiteCaller() || '';
        try { return orig(input, init); } finally { delete window.__rsuiteCaller; }
    };
})();

/* (1.5.0) Four plain choices instead of a list of services: where the model lives. Tavern's connection;
   a local model (found by «Find a running one»); an online service (any OpenAI-shaped address and key); or one
   of Tavern's saved profiles — those hidden behind one line, in a second list. «Local» and «online» are both
   «my own» underneath, each remembering its own address, so switching back and forth loses nothing. */
function ownKind() {
    const s = shared();
    // the address decides once there is one (typed elsewhere too); an empty one keeps the choice made here
    if (!String(s.baseUrl || '').trim()) return s.kind === 'local' ? 'local' : 'online';
    return isLocalUrl(s.baseUrl) ? 'local' : 'online';
}
function connKind() {
    const m = viaMode();
    if (m === 'tavern') return 'tavern';
    if (m.startsWith('profile:')) return 'profile';
    return ownKind();
}
function setKind(kind) {
    const s = shared();
    if (kind === 'tavern') { setViaMode('tavern'); return; }
    if (kind === 'profile') {
        const profs = connProfiles();
        const cur = viaMode();
        if (cur.startsWith('profile:') && profs.some(p => 'profile:' + p.id === cur)) { renderMode(); return; }
        if (!profs.length) { renderMode(); return; }
        setViaMode('profile:' + profs[0].id); return;
    }
    // local or online: both are «my own»; each keeps its own address to come back to
    if (viaMode() !== 'own') setViaMode('own');
    const was = ownKind();
    if (was !== kind || s.kind !== kind) {
        if (was !== kind) {
            s['own_' + was] = { baseUrl: s.baseUrl || '', apiKey: s.apiKey || '', model: s.model || '' };
            const back = s['own_' + kind] || (kind === 'local' ? { baseUrl: '', apiKey: LOCAL_KEY, model: '' } : { baseUrl: '', apiKey: '', model: '' });
            s.baseUrl = back.baseUrl || ''; s.apiKey = back.apiKey || ''; s.model = back.model || '';
        }
        s.kind = kind;
        saveSettingsDebounced();
        try { window.dispatchEvent(new CustomEvent('rpg:hub-conn')); } catch (e) { /* nobody listening */ }
    }
    bindConn();
}
function renderMode() {
    const sel = document.getElementById('rsh-conn-mode');
    if (!sel) return;
    const mode = viaMode();
    const kind = connKind();
    const profs = connProfiles();
    const gone = mode.startsWith('profile:') && !profs.some(p => 'profile:' + p.id === mode);
    sel.innerHTML = [['tavern', 'kTavern'], ['local', 'kLocal'], ['online', 'kOnline']].concat(profs.length || gone ? [['profile', 'kProfile']] : [])
        .map(([v, k]) => `<option value="${v}">${esc(t(k))}</option>`).join('');
    sel.value = kind;
    const pl = document.getElementById('rsh-conn-profline'), ps = document.getElementById('rsh-conn-prof');
    if (pl) pl.style.display = kind === 'profile' ? '' : 'none';
    if (ps) {
        ps.innerHTML = profs.map(p => `<option value="profile:${esc(p.id)}">${esc(p.name || p.id)}</option>`).join('') + (gone ? `<option value="${esc(mode)}">—</option>` : '');
        ps.value = mode;
    }
    const via = document.getElementById('rsh-conn-via');
    const own = document.getElementById('rsh-conn-own');
    const mine = kind === 'local' || kind === 'online';
    if (own) own.style.display = mine ? '' : 'none';
    const show = (id, on) => { const e = document.getElementById(id); if (e) e.style.display = on ? '' : 'none'; };
    show('rsh-conn-findline', kind === 'local'); show('rsh-conn-found', kind === 'local'); show('rsh-conn-keyline', kind === 'online');
    const ul = document.getElementById('rsh-conn-urllbl'); if (ul) ul.textContent = kind === 'local' ? t('connUrlLocal') : t('connUrl');
    const ui = document.getElementById('rsh-conn-url'); if (ui) ui.placeholder = kind === 'local' ? 'http://127.0.0.1:5001/v1' : 'https://…/v1';
    if (via) {
        via.style.display = mine ? 'none' : '';
        const p = profs.find(x => 'profile:' + x.id === mode);
        via.textContent = gone ? t('connProfileGone') : p ? t('connViaProfile', { what: p.name || p.id }) : (tavernWhat() ? t('connVia', { what: tavernWhat() }) : t('connNoTavern'));
        via.classList.toggle('warn', gone);
    }
}
// «Find a running one»: the usual local addresses, asked through Tavern's own server (no browser CORS in the way)
const LOCAL_SPOTS = [['KoboldCpp', 5001, 'koboldcpp'], ['LM Studio', 1234, 'generic'], ['Ollama', 11434, 'ollama'], ['oobabooga', 5000, 'ooba'], ['llama.cpp', 8080, 'llamacpp']];
async function findLocal() {
    const msg = document.getElementById('rsh-conn-findmsg'), box = document.getElementById('rsh-conn-found'), btn = document.getElementById('rsh-conn-find');
    if (msg) { msg.textContent = t('finding'); msg.classList.remove('ok', 'warn'); }
    if (box) box.innerHTML = '';
    if (btn) btn.classList.add('disabled');
    let headers = { 'Content-Type': 'application/json' };
    try { const h = getContext().getRequestHeaders(); if (h) headers = h; } catch (e) { /* older tavern */ }
    const found = (await Promise.all(LOCAL_SPOTS.map(async ([name, port, type]) => {
        try {
            const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 6000);
            const r = await fetch('/api/backends/text-completions/status', { method: 'POST', headers, signal: ac.signal, body: JSON.stringify({ api_server: `http://127.0.0.1:${port}`, api_type: type }) }).finally(() => clearTimeout(tm));
            if (!r.ok) return null;
            const j = await r.json();
            const models = Array.isArray(j && j.data) ? j.data.map(x => String(x && x.id || '')).filter(Boolean) : [];
            const model = models[0] || (j && j.result && j.result !== 'Valid' && j.result !== 'None' ? String(j.result) : '');
            return { name, port, model, models };
        } catch (e) { return null; }
    }))).filter(Boolean);
    if (btn) btn.classList.remove('disabled');
    if (!found.length) { if (msg) { msg.textContent = t('findNone'); msg.classList.add('warn'); } return found; }
    const use = (f) => {
        const s = shared();
        s.baseUrl = `http://127.0.0.1:${f.port}/v1`; s.apiKey = LOCAL_KEY; if (f.model) s.model = f.model; s.kind = 'local';
        saveSettingsDebounced();
        try { window.dispatchEvent(new CustomEvent('rpg:hub-conn')); } catch (e) { /* nobody listening */ }
        $('#rsh-conn-url').val(s.baseUrl); $('#rsh-conn-key').val(s.apiKey); $('#rsh-conn-model').val(s.model || '');
        const dl = document.getElementById('rsh-conn-models'); if (dl) dl.innerHTML = f.models.slice(0, 200).map(m => `<option value="${esc(m)}"></option>`).join('');
        if (msg) { msg.textContent = t('findOk', { name: f.name, model: f.model || '—' }); msg.classList.add('ok'); msg.classList.remove('warn'); }
        box && box.querySelectorAll('.rsh-fd').forEach(b => b.classList.toggle('on', b.dataset.port === String(f.port)));
        renderConn();
    };
    if (box) {
        box.innerHTML = found.map(f => `<button class="rsh-fd" data-port="${f.port}"><b>${esc(f.name)}</b><span>127.0.0.1:${f.port}${f.model ? ' · ' + esc(f.model) : ''}</span></button>`).join('');
        box.querySelectorAll('.rsh-fd').forEach(b => b.addEventListener('click', () => use(found.find(f => String(f.port) === b.dataset.port))));
    }
    use(found[0]);
    if (found.length > 1 && msg) msg.textContent = t('findOk', { name: found[0].name, model: found[0].model || '—' }) + ' ' + t('findPick');
    return found;
}
// the model list of the address in the field, with its own key (to that address only)
async function listModels() {
    const s = shared();
    const base = normBase(s.baseUrl);
    if (!base) { toastr.warning(t('modelsNone', { err: t('connUrl') })); return; }
    try {
        const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 15000);
        const key = String(s.apiKey || '').trim();
        const r = await fetch(base + '/models', { signal: ac.signal, headers: key ? { Authorization: 'Bearer ' + key } : {} }).finally(() => clearTimeout(tm));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const ids = (Array.isArray(j && j.data) ? j.data : Array.isArray(j) ? j : []).map(x => String(x && (x.id || x.name) || '')).filter(Boolean);
        if (!ids.length) throw new Error('empty');
        const dl = document.getElementById('rsh-conn-models'); if (dl) dl.innerHTML = ids.slice(0, 400).map(m => `<option value="${esc(m)}"></option>`).join('');
        toastr.success(t('modelsOk', { n: ids.length }));
        document.getElementById('rsh-conn-model')?.focus();
    } catch (e) { toastr.warning(t('modelsNone', { err: String(e && e.name === 'AbortError' ? 'timeout' : (e && e.message || e)) })); }
}

/* ============================================================
   EMBEDDINGS (1.3.0) — one address, key and model for memory search by meaning. The Diary and the
   Codex take them when their own address is blank. The key goes to this address only.
   ============================================================ */
function embStore() { const s = shared(); if (!s.embed || typeof s.embed !== 'object') s.embed = { url: '', key: '', model: '' }; return s.embed; }
function embFor(key) {
    const x = extension_settings[key];
    if (!x) return null;
    const on = key === 'rpg_diary' ? !!x.useEmbeddings : !!x.vectors;
    const from = String(x.embedUrl || '').trim() ? 'own' : String(embStore().url || '').trim() ? 'hub' : 'conn';
    return { on, from };
}
function renderEmb() {
    const box = document.getElementById('rsh-emb-list');
    if (!box) return;
    const rows = [['rpg_diary', 'RPG Diary'], ['rpg_codex', 'RPG Codex']].map(([k, n]) => ({ n, e: embFor(k) })).filter(r => r.e);
    box.innerHTML = rows.map(r => `<div class="rsh-cline ${r.e.on ? 'own' : ''}"><span class="rsh-cname">${esc(r.n)}</span>
        <span class="rsh-cval ${r.e.on ? '' : 'shared'}">${esc(r.e.on ? t('embOn') : t('embOff'))} · ${esc(t(r.e.from === 'own' ? 'embOwnAddr' : r.e.from === 'hub' ? 'embFromHub' : 'embFromConn'))}</span></div>`).join('');
}
async function testEmb() {
    const e = embStore();
    const url = normBase(e.url);
    if (!url || !String(e.model || '').trim()) { toastr.warning(t('embNeed')); return; }
    const btn = document.getElementById('rsh-emb-test');
    if (btn) btn.classList.add('disabled');
    try {
        const key = String(e.key || '').trim() || (isLocalUrl(url) ? LOCAL_KEY : '');
        const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 30000);
        const r = await fetch(url + '/embeddings', { method: 'POST', signal: ac.signal, headers: { 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: String(e.model).trim(), input: ['test'], encoding_format: 'float' }) }).finally(() => clearTimeout(tm));
        if (!r.ok) { let d = ''; try { const j = await r.json(); d = (j.error && (j.error.message || j.error)) || ''; } catch (_) { } throw new Error('HTTP ' + r.status + (d ? ' — ' + String(d).slice(0, 160) : '')); }
        const j = await r.json();
        const dim = (j && j.data && j.data[0] && Array.isArray(j.data[0].embedding)) ? j.data[0].embedding.length : 0;
        if (!dim) throw new Error('empty');
        toastr.success(t('embOk', { model: String(e.model).trim(), dim }));
    } catch (err) {
        toastr.error(t('embFail', { err: String(err && err.name === 'AbortError' ? 'timeout' : (err && err.message || err)) }), '', { timeOut: 10000 });
    } finally { if (btn) btn.classList.remove('disabled'); }
}
function bindEmb() {
    const e = embStore();
    const put = (id, k) => $(id).val(e[k] || '').off('change').on('change', function () { embStore()[k] = String($(this).val()).trim(); saveSettingsDebounced(); renderEmb(); });
    put('#rsh-emb-url', 'url'); put('#rsh-emb-key', 'key'); put('#rsh-emb-model', 'model');
    $('#rsh-emb-test').off('click').on('click', testEmb);
    renderEmb();
}

/* ============================================================
   PICTURES (1.4.0) — one cloud and one local ComfyUI; ticked per extension. Only the connection is
   given: each extension keeps its style, size, checkpoint and LoRAs. Nothing ticked — its own settings.
   ============================================================ */
const IMG_EXT = [
    { key: 'character_lens', name: 'Character Lens', comfy: true, note: 'imgLensCg' },
    { key: 'rpg_map_engine', name: 'RPG Map & Locations', comfy: false },
    { key: 'rpg_dungeons', name: 'RPG Dungeons', comfy: true },
    { key: 'rpg_phone', name: 'RPG Phone', comfy: true }
];
function imgStore() {
    const s = shared();
    if (!s.images || typeof s.images !== 'object') s.images = {};
    const i = s.images;
    if (!i.cloud || typeof i.cloud !== 'object') i.cloud = { mode: 'auto', url: '', key: '', model: '' };
    if (!i.local || typeof i.local !== 'object') i.local = { url: '' };
    if (!i.use || typeof i.use !== 'object') i.use = {};
    return i;
}
function imgChanged() { saveSettingsDebounced(); renderImg(); try { window.dispatchEvent(new CustomEvent('rpg:hub-images')); } catch (e) { /* nobody listening */ } }
function renderImg() {
    const box = document.getElementById('rsh-img-list');
    if (!box) return;
    const i = imgStore();
    const cloudOk = !!(String(i.cloud.url || '').trim() && String(i.cloud.model || '').trim());
    const localOk = !!String(i.local.url || '').trim();
    const rows = IMG_EXT.filter(x => extension_settings[x.key]);
    box.innerHTML = rows.length ? rows.map(x => {
        const u = i.use[x.key] || '';
        return `<div class="rsh-imgrow">
            <span class="rsh-cname">${esc(x.name)}${x.note ? ` <small>${esc(t(x.note))}</small>` : ''}</span>
            <label class="rsh-tick ${cloudOk ? '' : 'off'}"><input type="checkbox" data-img="${esc(x.key)}" data-kind="cloud" ${u === 'cloud' ? 'checked' : ''}> ${t('imgCloud')}</label>
            ${x.comfy ? `<label class="rsh-tick ${localOk ? '' : 'off'}"><input type="checkbox" data-img="${esc(x.key)}" data-kind="local" ${u === 'local' ? 'checked' : ''}> ${t('imgLocal')}</label>` : `<span class="rsh-tick off">${t('imgNoComfy')}</span>`}
            <span class="rsh-cval ${u ? '' : 'shared'}">${u ? '' : esc(t('imgOwn'))}</span>
        </div>`;
    }).join('') : `<div class="rsh-note">${t('connNone')}</div>`;
    box.querySelectorAll('input[data-img]').forEach(cb => cb.addEventListener('change', () => {
        const st = imgStore(), k = cb.dataset.img, kind = cb.dataset.kind;
        if (cb.checked) {
            const ready = kind === 'cloud' ? !!(String(st.cloud.url || '').trim() && String(st.cloud.model || '').trim()) : !!String(st.local.url || '').trim();
            if (!ready) { cb.checked = false; toastr.warning(t(kind === 'cloud' ? 'imgNeedCloud' : 'imgNeedLocal')); return; }
            st.use[k] = kind;            // one or the other: ticking one unticks the other
        } else if (st.use[k] === kind) delete st.use[k];
        imgChanged();
    }));
}
async function testComfy() {
    const url = String(imgStore().local.url || '').trim().replace(/\/+$/, '');
    if (!url) { toastr.warning(t('imgNeedLocal')); return; }
    const btn = document.getElementById('rsh-img-test');
    if (btn) btn.classList.add('disabled');
    try {
        const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 15000);
        const r = await fetch(url + '/object_info/CheckpointLoaderSimple', { signal: ac.signal }).finally(() => clearTimeout(tm));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const list = j && j.CheckpointLoaderSimple && j.CheckpointLoaderSimple.input && j.CheckpointLoaderSimple.input.required && j.CheckpointLoaderSimple.input.required.ckpt_name;
        const n = Array.isArray(list) && Array.isArray(list[0]) ? list[0].length : 0;
        toastr.success(t('imgLocalOk', { n }));
    } catch (e) {
        toastr.error(t('imgLocalFail', { err: String(e && e.name === 'AbortError' ? 'timeout' : (e && e.message || e)) }), '', { timeOut: 10000 });
    } finally { if (btn) btn.classList.remove('disabled'); }
}
function bindImg() {
    const i = imgStore();
    const put = (id, obj, k) => $(id).val(obj[k] || '').off('change').on('change', function () { obj[k] = String($(this).val()).trim(); imgChanged(); });
    $('#rsh-img-mode').val(i.cloud.mode || 'auto').off('change').on('change', function () { imgStore().cloud.mode = String($(this).val()); imgChanged(); });
    put('#rsh-img-url', i.cloud, 'url'); put('#rsh-img-key', i.cloud, 'key'); put('#rsh-img-model', i.cloud, 'model');
    put('#rsh-img-local', i.local, 'url');
    $('#rsh-img-test').off('click').on('click', testComfy);
    renderImg();
}

function renderConn() {
    const box = document.getElementById('rsh-conn-list');
    if (!box) return;
    const rows = connRows();
    const own = rows.filter(r => r.own);
    box.innerHTML = rows.length ? rows.map(r => `
        <div class="rsh-cline ${r.own ? 'own' : ''}">
            <span class="rsh-cname">${esc(r.name)}</span>
            ${r.own
            ? `<span class="rsh-cval" title="${esc(r.url || t('connSharedUrl'))}">${esc(r.model)}</span>
                 <button class="rsh-mini" data-conn="${esc(r.key)}">${t('connUseShared')}</button>`
            : `<span class="rsh-cval shared">${t('connShared')}</span>`}
        </div>`).join('') : `<div class="rsh-note">${t('connNone')}</div>`;

    const sum = document.getElementById('rsh-conn-sum');
    if (sum) sum.textContent = rows.length
        ? t('connSummary', { shared: rows.length - own.length, own: own.length })
        : '';

    box.querySelectorAll('[data-conn]').forEach(b =>
        b.addEventListener('click', () => useSharedFor(b.dataset.conn)));

    const local = isLocalUrl(shared().baseUrl);
    const warn = document.getElementById('rsh-conn-local');
    if (warn) warn.style.display = local ? '' : 'none';
    // the placeholder is the cheapest place to say "you may leave this empty"
    const keyInput = document.getElementById('rsh-conn-key');
    if (keyInput) keyInput.placeholder = local ? t('connKeyLocal') : 'sk-...';
}

function bindConn() {
    if (viaMode() === 'own' && shared().mode && shared().mode !== 'own') { shared().mode = 'own'; saveSettingsDebounced(); }
    if (viaMode() === 'own') normalizeShared();          // a profile saved before this fix is repaired on open
    const s = shared();
    renderMode();
    $('#rsh-conn-mode').off('change').on('change', function () { setKind(String($(this).val() || 'online')); });
    $('#rsh-conn-prof').off('change').on('change', function () { const v = String($(this).val() || ''); if (v.startsWith('profile:')) setViaMode(v); });
    $('#rsh-conn-find').off('click').on('click', findLocal);
    $('#rsh-conn-modbtn').off('click').on('click', listModels);
    $('#rsh-conn-url').val(s.baseUrl || '').off('change').on('change', function () {
        const url = String($(this).val()).trim();
        shared().baseUrl = url;
        /* Local servers ignore the key, but the OpenAI-shaped clients in the suite send
           an Authorization header regardless and some refuse to build one from an empty
           string. Rather than leave that as a chore to be done by hand in every panel,
           a neutral placeholder is written once — and said out loud, because a field
           filling itself in is otherwise alarming. */
        if (normalizeShared() === 'filled') {
            $('#rsh-conn-key').val(LOCAL_KEY);
            toastr.info(t('connLocalFilled'));
        }
        saveSettingsDebounced();
        renderConn();
    });
    $('#rsh-conn-key').val(s.apiKey || '').off('change').on('change', function () {
        shared().apiKey = String($(this).val()).trim();
        if (normalizeShared() === 'filled') $('#rsh-conn-key').val(LOCAL_KEY);
        saveSettingsDebounced(); renderConn();
    });
    $('#rsh-conn-model').val(s.model || '').off('change').on('change', function () {
        shared().model = String($(this).val()).trim();
        if (normalizeShared() === 'filled') $('#rsh-conn-key').val(LOCAL_KEY);
        saveSettingsDebounced(); renderConn();
    });
    renderConn();
}

/* ============================================================
   STATE PER ROW
   Everything the panel shows is derived from one of these, and every one of them
   is reached without the person pressing anything: opening the drawer is the only
   input. Buttons that ask you to go and find out are buttons that should have been
   a loading spinner.
   ============================================================ */
const ST = { CHECK: 'checking', MISS: 'missing', READY: 'ready', UPD: 'update', ZIP: 'zip', UNK: 'unknown', WORK: 'working' };
const state = {};          // url -> ST.*
let versionSupported = true;
let checked = false;       // versions have been looked at once this session

function stateOf(item) {
    if (item.preset) return null;
    if (state[item.url]) return state[item.url];
    return isInstalled(item) ? ST.CHECK : ST.MISS;
}

async function checkVersion(item) {
    // A build that cannot report versions is not the same thing as an extension that
    // has no repository behind it. Calling both "from a zip" was simply untrue, and
    // it turned one 404 into a wrong label on every row.
    if (!versionSupported) return ST.UNK;
    try {
        // git fetch can sit there for a long time on a bad connection, and a row that
        // says "checking" for ever is worse than one that admits it does not know.
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 15000);
        const r = await fetch('/api/extensions/version', {
            method: 'POST',
            headers: getRequestHeaders(),
            signal: ac.signal,
            body: JSON.stringify({ extensionName: folderOf(item.url), global: isGlobalFor(item.url) })
        }).finally(() => clearTimeout(timer));
        if (r.status === 404) { versionSupported = false; return ST.UNK; }
        if (!r.ok) return ST.ZIP;
        const d = await r.json();
        if (typeof d?.isUpToDate !== 'boolean') return ST.UNK;
        return d.isUpToDate ? ST.READY : ST.UPD;
    } catch (e) { return versionSupported ? ST.ZIP : ST.UNK; }
}

/* Checked one at a time and painted as each answer lands, so the list fills in
   rather than freezing until all fifteen are done. */
async function checkAll(force) {
    if (checked && !force) return;
    checked = true;
    for (const item of catalog) {
        if (item.preset || !isInstalled(item)) continue;
        if (state[item.url] === ST.WORK) continue;      // the person is acting on this row
        state[item.url] = ST.CHECK; paintRow(item);
        let st;
        try { st = await checkVersion(item); } catch (e) { st = ST.ZIP; }
        if (state[item.url] === ST.CHECK) { state[item.url] = st; paintRow(item); }
        paintTotals();
    }
    paintTotals();
    if (settings.autoUpdate === 'auto') await updateAll(true);
}

/* ============================================================
   DOING THINGS
   ============================================================ */
async function doInstall(item) {
    if (state[item.url] === ST.WORK) return;
    state[item.url] = ST.WORK; paintRow(item);
    let ok = false;
    try {
        await installOne(item.url);
        ok = true;
    } catch (e) {
        console.error('[Suite Hub] install failed:', item.name, e);
        // git will not clone into a folder that already exists, and a delete that only
        // half succeeded — common on Windows, where .git objects are read-only — leaves
        // exactly that. Try once more with the leftovers removed before giving up.
        let retried = false;
        try {
            await loadFolders();
            if (entryFor(item.url)) {
                await fetch('/api/extensions/delete', {
                    method: 'POST', headers: getRequestHeaders(),
                    body: JSON.stringify({ extensionName: folderOf(item.url), global: isGlobalFor(item.url) })
                });
                installedFolders = null; await loadFolders();
                await installOne(item.url);
                ok = true; retried = true;
            }
        } catch (e2) { console.error('[Suite Hub] retry failed:', e2); }
        if (!ok) {
            const folder = folderOf(item.url);
            const why = (e && e.detail) ? e.detail : '';
            toastr.error(why
                ? t('failoneWhy', { name: item.name, why })
                : t('failoneFolder', { name: item.name, folder }), '', { timeOut: 15000 });
        } else if (retried) {
            console.log('[Suite Hub] installed after clearing leftovers:', item.name);
        }
    }
    // Whatever happened above, the row must not be left spinning: a state is decided
    // here and nowhere else. Re-reading the folders and asking for a version are both
    // allowed to fail without taking the row down with them.
    if (ok) {
        try { installedFolders = null; await loadFolders(); } catch (e) { }
        let st = ST.READY;
        try { st = await checkVersion(item); } catch (e) { st = ST.ZIP; }
        state[item.url] = (st === ST.UPD) ? ST.READY : st;   // just cloned: it IS current
        needsReload(true);
    } else {
        state[item.url] = ST.MISS;
    }
    paintRow(item); paintTotals();
}

async function doUpdate(item, silent) {
    if (state[item.url] === ST.WORK) return false;
    const before = state[item.url];
    state[item.url] = ST.WORK; paintRow(item);
    try {
        const r = await updateOne(item.url);
        state[item.url] = ST.READY;
        if (!(r && r.isUpToDate === true)) needsReload(true);
        paintRow(item);
        return true;
    } catch (e) {
        console.warn('[Suite Hub] update skipped:', item.name, '->', folderOf(item.url), e && e.message);
        state[item.url] = ST.ZIP;                // no repository behind it
        if (!silent && before === ST.UPD) toastr.warning(t('failupd', { name: item.name }));
        paintRow(item);
        return false;
    }
}

/* Deleting is the one thing here that destroys something, so it is the one thing
   that asks first. The settings of a removed extension stay in SillyTavern's own
   settings.json — that is its business, not ours, and it means reinstalling later
   brings your configuration back. */
async function doDelete(item) {
    if (state[item.url] === ST.WORK) return;
    if (!confirm(t('delAsk', { name: item.name }))) return;
    state[item.url] = ST.WORK; paintRow(item);
    try {
        const r = await fetch('/api/extensions/delete', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ extensionName: folderOf(item.url), global: isGlobalFor(item.url) })
        });
        if (r.status === 404) throw new Error('no delete endpoint');
        if (!r.ok) {
            const detail = await serverSays(r);
            console.error('[Suite Hub] delete refused:', r.status, detail, '| folder:', folderOf(item.url), '| global:', isGlobalFor(item.url));
            const err = new Error('HTTP ' + r.status + (detail ? ': ' + detail : ''));
            err.detail = detail; throw err;
        }
        installedFolders = null; await loadFolders();
        delete state[item.url];
        toastr.info(t('delDone', { name: item.name }));
        needsReload(true);
    } catch (e) {
        console.error('[Suite Hub] delete failed:', item.name, e);
        toastr.warning((e && e.detail)
            ? t('delFailWhy', { name: item.name, why: e.detail })
            : t('delFail', { name: item.name }), '', { timeOut: 15000 });
        delete state[item.url];
    }
    paintRow(item); paintTotals();
}

async function installMissing() {
    const todo = catalog.filter(x => !x.preset && stateOf(x) === ST.MISS);
    for (const item of todo) await doInstall(item);
    paintTotals();
}

async function updateAll(silent) {
    const todo = catalog.filter(x => stateOf(x) === ST.UPD);
    for (const item of todo) await doUpdate(item, silent);
    paintTotals();
}

function needsReload(on) {
    const b = document.getElementById('rsh-reload');
    if (b) b.style.display = on ? '' : 'none';
}

/* ============================================================
   PAINTING
   ============================================================ */
function rowHtml(item) {
    const st = stateOf(item);
    const d = (item.desc && (item.desc[RU() ? 'ru' : 'en'] || item.desc.en)) || '';
    return `
    <div class="rsh-row" data-url="${esc(item.url)}">
        <div class="rsh-emoji">${esc(item.emoji || '📦')}</div>
        <div class="rsh-body">
            <div class="rsh-name">${esc(item.name)}${item.core ? '<span class="rsh-tag">core</span>' : ''}</div>
            <div class="rsh-desc">${esc(d)}</div>
        </div>
        <div class="rsh-act"></div>
        <a class="rsh-page" href="${esc(item.url)}" target="_blank" rel="noopener" title="${esc(t('bOpen'))}">↗</a>
    </div>`;
}

/* (1.5.0) Each installed extension can be switched on and off right here: the switch is the extension's own
   «Enable» box (so its own code does what it always does), pressed from the hub. When its settings have not been
   drawn yet, its saved setting is changed and a reload finishes the job — said so. */
const ENABLE_BOX = { tavern_rpg_engine: 'rpg-eng-enabled', rpg_map_engine: 'rpg-map-enabled', rpg_diary: 'rpgd-enable', rpg_vitals: 'rpg-vit-enabled', rpg_equipment: 'rpg-eq-enabled', rpg_vendors: 'rpg-vnd-enabled', rpg_status_bar: 'rpg-enabled', rpg_info_box: 'rpgib-enabled', dual_model_thoughts: 'dmt-enabled', rpg_game_companion: 'rpg-game-enabled', character_lens: 'cl_enabled', tavern_doors: 'doors-enabled', rpg_phone: 'rph-enabled', rpg_living_scene: 'rls-enabled', rpg_dungeons: 'rdg-enabled', rpg_hub: 'rhub-enabled', rpg_codex: 'cx-enabled' };
function extOn(key) {
    const box = ENABLE_BOX[key] && document.getElementById(ENABLE_BOX[key]);
    if (box) return !!box.checked;
    const x = extension_settings[key];
    return !!(x && x.enabled);
}
function setExtOn(item, on) {
    const key = item.key;
    const box = ENABLE_BOX[key] && document.getElementById(ENABLE_BOX[key]);
    if (box) {
        if (box.checked !== on) { box.checked = on; box.dispatchEvent(new Event('change', { bubbles: true })); box.dispatchEvent(new Event('input', { bubbles: true })); }
        return true;
    }
    if (!extension_settings[key] || typeof extension_settings[key] !== 'object') return false;
    extension_settings[key].enabled = on; saveSettingsDebounced();
    toastr.info(t('swLater', { name: item.name }));
    return true;
}
// one plain block of switches for what is installed — full contrast, apart from the install list
function paintSwitches() {
    const box = document.getElementById('rsh-switches');
    if (!box) return;
    const items = catalog.filter(x => !x.preset && x.key && ENABLE_BOX[x.key] && (extension_settings[x.key] || document.getElementById(ENABLE_BOX[x.key])));
    box.innerHTML = items.map(item => { const on = extOn(item.key); return `<label class="rsh-swrow" title="${esc(t('swTip'))}"><span class="rsh-swname">${esc(item.emoji || '')} ${esc(item.name)}</span><span class="rsh-swl">${esc(on ? t('swOn') : t('swOff'))}</span><input type="checkbox" data-sw="${esc(item.key)}" ${on ? 'checked' : ''}><span class="rsh-swt" aria-hidden="true"></span></label>`; }).join('');
    box.querySelectorAll('[data-sw]').forEach(cb => cb.addEventListener('change', () => {
        const item = items.find(x => x.key === cb.dataset.sw);
        if (!item || !setExtOn(item, cb.checked)) cb.checked = !cb.checked;
        const lb = cb.parentElement.querySelector('.rsh-swl'); if (lb) lb.textContent = cb.checked ? t('swOn') : t('swOff');
    }));
    const head = document.getElementById('rsh-sw-head'); if (head) head.style.display = items.length ? '' : 'none';
}
// switched in the extension's own settings: the hub follows
document.addEventListener('change', (e) => { const id = e.target && e.target.id; if (id && Object.values(ENABLE_BOX).includes(id) && !e.target.closest('#rsh-switches')) paintSwitches(); });
/* (1.5.3) ONE LANGUAGE FOR THE WHOLE SUITE. Each extension keeps its own «Language» list; this choice sets all of
   them at once — pressing each one, as a person would, so every extension does what it always does on a change.
   An extension whose settings are drawn later (installed, or slow to load) is set when they appear. Changing one
   of them by hand afterwards means «each its own» again. Only the screen's language: the translator's languages
   (Dual-Model Thoughts) and the Rabbit Hole's story language are left alone. */
const LANG_BOX = ['rpg-eng-lang', 'rpg-map-language', 'rpgd-lang', 'rpg-vit-lang', 'rpg-eq-lang', 'rpg-vnd-lang', 'rpg-language', 'rbd-lang', 'tbe-lang', 'rpgib-lang', 'dmt-language', 'rpg-game-lang', 'doors-lang', 'rph-lang', 'rls-lang', 'rdg-uilang', 'rhub-lang', 'cx-lang'];
let langSetting = false;
function applySuiteLang(lang) {
    if (lang !== 'en' && lang !== 'ru') return 0;
    let n = 0;
    langSetting = true;
    try {
        for (const id of LANG_BOX) {
            const el = document.getElementById(id);
            if (!el || el.value === lang || ![...el.options].some(o => o.value === lang)) continue;
            el.value = lang;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            n++;
        }
    } finally { langSetting = false; }
    if (settings.language !== lang) { settings.language = lang; save(); mount(); }
    return n;
}
// set by hand in an extension's own settings: the suite no longer speaks one language
document.addEventListener('change', (e) => {
    const id = e.target && e.target.id;
    if (langSetting || !id || !LANG_BOX.includes(id) || !settings.suiteLang || e.target.value === settings.suiteLang) return;
    settings.suiteLang = ''; save();
    const sel = document.getElementById('rsh-suitelang'); if (sel) sel.value = '';
});
// settings drawn after the hub: set them too, a few times while the page settles
function lateSuiteLang() {
    if (!settings.suiteLang) return;
    for (const ms of [1500, 5000, 12000]) setTimeout(() => { if (settings.suiteLang) applySuiteLang(settings.suiteLang); }, ms);
}
function paintRow(item) {
    const row = document.querySelector(`.rsh-row[data-url="${CSS.escape(item.url)}"]`);
    if (!row) return;
    const act = row.querySelector('.rsh-act');
    const st = stateOf(item);
    row.className = 'rsh-row' + (st ? ' rsh-' + st : '');

    if (item.preset) {
        act.innerHTML = `<a class="rsh-btn ghost" href="${esc(item.url)}" target="_blank" rel="noopener">${t('bInstall')}</a>`;
        return;
    }
    if (st === ST.WORK || st === ST.CHECK) {
        act.innerHTML = `<span class="rsh-spin"></span><span class="rsh-lbl">${st === ST.WORK ? t('stWorking') : t('stChecking')}</span>`;
        return;
    }
    if (st === ST.MISS) {
        act.innerHTML = `<button class="rsh-btn go" data-do="install">${t('bInstall')}</button>`;
    } else if (st === ST.UPD) {
        act.innerHTML = `<button class="rsh-btn upd" data-do="update">${t('bUpdate')}</button>`;
    } else if (st === ST.ZIP) {
        act.innerHTML = `<span class="rsh-lbl zip" title="${esc(t('zipHint'))}">${t('stZip')}</span>`;
    } else if (st === ST.UNK) {
        act.innerHTML = `<span class="rsh-lbl ok">✓ ${t('stInstalled')}</span>`;
    } else {
        act.innerHTML = `<span class="rsh-lbl ok">✓ ${t('stReady')}</span>`;
    }
    // Anything actually on disk can be taken off it. Small and last, so it is never
    // the thing your eye lands on.
    if (st !== ST.MISS) {
        act.insertAdjacentHTML('beforeend',
            `<button class="rsh-x" data-do="delete" title="${esc(t('delTip'))}">✕</button>`);
    }
    act.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => {
        const what = b.dataset.do;
        if (what === 'install') doInstall(item);
        else if (what === 'update') doUpdate(item);
        else doDelete(item);
    }));
}

function paintTotals() {
    paintSwitches();
    const real = catalog.filter(x => !x.preset);
    const miss = real.filter(x => stateOf(x) === ST.MISS).length;
    const upd = real.filter(x => stateOf(x) === ST.UPD).length;
    const have = real.length - miss;

    const c = document.getElementById('rsh-counts');
    if (c) c.textContent = t('counts', { have, all: real.length });

    const bi = document.getElementById('rsh-allinstall');
    if (bi) { bi.style.display = miss ? '' : 'none'; bi.textContent = t('allInstall', { n: miss }); }
    const bu = document.getElementById('rsh-allupdate');
    if (bu) { bu.style.display = upd ? '' : 'none'; bu.textContent = t('allUpdate', { n: upd }); }

    const ok = document.getElementById('rsh-allset');
    const settled = !miss && !upd && catalog.every(x => stateOf(x) !== ST.CHECK);
    if (ok) ok.style.display = settled ? '' : 'none';
}

function render() {
    const box = document.getElementById('rsh-list');
    if (!box) return;
    box.innerHTML = catalog.map(rowHtml).join('');
    catalog.forEach(paintRow);
    paintTotals();
}

/* ---------- the core, installed with the hub ---------- */
async function firstRun() {
    if (settings.greeted) return;
    settings.greeted = true; save();
    const core = catalog.find(x => x.core && !x.preset);
    if (!core || isInstalled(core)) return;
    state[core.url] = ST.WORK; paintRow(core);
    try {
        await installOne(core.url);
        installedFolders = null; await loadFolders();
        state[core.url] = ST.READY;
        toastr.success(t('coreDone'));
        needsReload(true);
    } catch (e) {
        console.error('[Suite Hub] core install failed:', e);
        state[core.url] = ST.MISS;
        toastr.warning(t('coreFail'));
    }
    paintRow(core); paintTotals();
}

/* ============================================================
   PANEL
   ============================================================ */
function panelHtml() {
    return `
<div class="extension_settings rsh-settings">
  <div class="inline-drawer">
    <div class="rsh-drawer inline-drawer-header" style="cursor:pointer;">
      <b>🧩 ${t('title')}</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content" style="display:none;padding-top:10px;">
      <div class="rsh-top">
        <span class="rsh-introtxt">${t('intro')}</span>
        <span id="rsh-counts" class="rsh-counts"></span>
      </div>
      <div class="rsh-conn" id="rsh-conn">
        <div class="rsh-connhead" id="rsh-conn-toggle">
          <i class="fa-solid fa-plug"></i>
          <b>${t('connTitle')}</b>
          <span id="rsh-conn-sum" class="rsh-counts"></span>
          <i class="fa-solid fa-chevron-down rsh-chev"></i>
        </div>
        <div class="rsh-connbody" id="rsh-conn-body" style="display:none;">
          <div class="rsh-note">${t('connHint')}</div>
          <div class="rsh-line"><label>${t('connMode')}</label>
            <select id="rsh-conn-mode" class="text_pole"></select></div>
          <div class="rsh-line" id="rsh-conn-profline" style="display:none;"><label>${t('kProfileLbl')}</label>
            <select id="rsh-conn-prof" class="text_pole"></select></div>
          <div id="rsh-conn-via" class="rsh-note local" style="display:none;"></div>
          <div id="rsh-conn-own">
          <div class="rsh-line" id="rsh-conn-findline"><div id="rsh-conn-find" class="menu_button rsh-mini"><i class="fa-solid fa-magnifying-glass"></i> ${t('findBtn')}</div><span id="rsh-conn-findmsg" class="rsh-note"></span></div>
          <div id="rsh-conn-found" class="rsh-found"></div>
          <div class="rsh-line"><label id="rsh-conn-urllbl">${t('connUrl')}</label>
            <input type="text" id="rsh-conn-url" class="text_pole" placeholder="https://…/v1"></div>
          <div class="rsh-line" id="rsh-conn-keyline"><label>${t('connKey')}</label>
            <input type="password" id="rsh-conn-key" class="text_pole" placeholder="sk-..."></div>
          <div class="rsh-line"><label>${t('connModel')}</label>
            <input type="text" id="rsh-conn-model" class="text_pole" list="rsh-conn-models" placeholder="">
            <datalist id="rsh-conn-models"></datalist>
            <div id="rsh-conn-modbtn" class="menu_button rsh-mini">${t('modelsBtn')}</div></div>
          <div id="rsh-conn-local" class="rsh-note local" style="display:none;">${t('connLocal')}</div>
          </div>
          <div class="rsh-note rsh-tip">❗ ${t('connTip')}</div>
          <div id="rsh-conn-list" class="rsh-connlist"></div>
          <div class="rsh-subhead"><i class="fa-solid fa-magnet"></i> <b>${t('embTitle')}</b></div>
          <div class="rsh-note">${t('embHint')}</div>
          <div class="rsh-line"><label>${t('connUrl')}</label>
            <input type="text" id="rsh-emb-url" class="text_pole" placeholder="https://…/v1"></div>
          <div class="rsh-line"><label>${t('connKey')}</label>
            <input type="password" id="rsh-emb-key" class="text_pole" placeholder="sk-..."></div>
          <div class="rsh-line"><label>${t('connModel')}</label>
            <input type="text" id="rsh-emb-model" class="text_pole" placeholder="openai/text-embedding-3-small">
            <div id="rsh-emb-test" class="menu_button rsh-mini">${t('embTest')}</div></div>
          <div id="rsh-emb-list" class="rsh-connlist"></div>
          <div class="rsh-subhead"><i class="fa-solid fa-image"></i> <b>${t('imgTitle')}</b></div>
          <div class="rsh-note">${t('imgHint')}</div>
          <div class="rsh-minihead">☁ ${t('imgCloud')}</div>
          <div class="rsh-line"><label>${t('imgType')}</label>
            <select id="rsh-img-mode" class="text_pole"><option value="auto">${t('imgTypeAuto')}</option><option value="openai">${t('imgTypeOpenai')}</option><option value="openrouter">${t('imgTypeOr')}</option></select></div>
          <div class="rsh-line"><label>${t('connUrl')}</label>
            <input type="text" id="rsh-img-url" class="text_pole" placeholder="https://…/v1"></div>
          <div class="rsh-line"><label>${t('connKey')}</label>
            <input type="password" id="rsh-img-key" class="text_pole" placeholder="sk-..."></div>
          <div class="rsh-line"><label>${t('connModel')}</label>
            <input type="text" id="rsh-img-model" class="text_pole" placeholder="flux.1-schnell"></div>
          <div class="rsh-minihead">🖥 ${t('imgLocal')}</div>
          <div class="rsh-line"><label>${t('imgLocalUrl')}</label>
            <input type="text" id="rsh-img-local" class="text_pole" placeholder="http://127.0.0.1:8188">
            <div id="rsh-img-test" class="menu_button rsh-mini">${t('imgTest')}</div></div>
          <div class="rsh-minihead">${t('imgWho')}</div>
          <div id="rsh-img-list" class="rsh-imglist"></div>
        </div>
      </div>
      <div id="rsh-slot-seal"></div><!-- the suite seal's settings move in here (suite core 4 and newer) -->
      <div class="rsh-line rsh-suitelang"><label for="rsh-suitelang"><i class="fa-solid fa-language" aria-hidden="true"></i> ${t('suiteLang')}</label>
        <select id="rsh-suitelang" class="text_pole" title="${esc(t('suiteLangTip'))}"><option value="">${t('suiteLangOwn')}</option><option value="ru">Русский</option><option value="en">English</option></select></div>
      <div class="rsh-subhead" id="rsh-sw-head" style="display:none;"><i class="fa-solid fa-toggle-on"></i> <b>${t('swTitle')}</b></div>
      <div id="rsh-switches" class="rsh-switches"></div>
      <div id="rsh-list" class="rsh-list"></div>
      <div id="rsh-allset" class="rsh-allset" style="display:none;">✅ ${t('allset')}</div>
      <div class="rsh-actions">
        <div id="rsh-allinstall" class="menu_button rsh-primary" style="display:none;"></div>
        <div id="rsh-allupdate" class="menu_button rsh-primary" style="display:none;"></div>
        <div id="rsh-reload" class="menu_button rsh-primary" style="display:none;">${t('reload')}</div>
      </div>
      <div class="rsh-more">
        <div class="rsh-morebody">
          <div class="rsh-line"><label>${t('lang')}</label>
            <select id="rsh-lang" class="text_pole"><option value="en">English</option><option value="ru">Русский</option></select></div>
          <div class="rsh-line"><label>${t('updMode')}</label>
            <select id="rsh-updmode" class="text_pole">
              <option value="manual">${t('updManual')}</option>
              <option value="auto">${t('updAuto')}</option>
            </select></div>
          <label class="checkbox_label"><input type="checkbox" id="rsh-global"> <span>${t('globalLbl')}</span></label>
          <div class="rsh-note">${t('globalHint')}</div>
          <div class="rsh-note">${t('needgit')}</div>
        </div>
      </div>
    </div>
  </div>
</div>`;
}

function bind() {
    $('.rsh-drawer').off('click').on('click', function () {
        const body = $(this).next();
        body.slideToggle();
        $(this).find('.inline-drawer-icon').toggleClass('down up');
        // Opening the panel IS the request to check: no button for it.
        if (body.is(':hidden')) checkAll(false);
    });
    $('#rsh-lang').val(settings.language).off('change').on('change', function () {
        settings.language = $(this).val(); save(); mount(); checkAll(true);
    });
    $('#rsh-suitelang').val(settings.suiteLang || '').off('change').on('change', function () {
        const v = $(this).val();
        settings.suiteLang = v === 'en' || v === 'ru' ? v : ''; save();
        if (settings.suiteLang) { const n = applySuiteLang(settings.suiteLang); toastr.success(t('suiteLangDone', { n })); }
    });
    $('#rsh-updmode').val(settings.autoUpdate).off('change').on('change', function () {
        settings.autoUpdate = $(this).val(); save();
        if (settings.autoUpdate === 'auto') updateAll(true);
    });
    $('#rsh-global').prop('checked', !!settings.globalInstall).off('change').on('change', async function () {
        settings.globalInstall = this.checked; save();
        installedFolders = null; await loadFolders(); checkAll(true); render();
    });
    $('#rsh-conn-toggle').off('click').on('click', function () {
        const body = $('#rsh-conn-body');
        body.slideToggle(140);
        $(this).find('.rsh-chev').toggleClass('open');
    });
    bindConn();
    bindEmb();
    bindImg();
    $('#rsh-allinstall').off('click').on('click', installMissing);
    $('#rsh-allupdate').off('click').on('click', () => updateAll(false));
    $('#rsh-reload').off('click').on('click', () => location.reload());
}

function mount() {
    $('.rsh-settings').remove();
    const holder = document.getElementById('extensions_settings') || document.getElementById('extensions_settings2');
    if (!holder) return;
    $(holder).prepend(panelHtml());
    bind();
    render();
}

window.RPG_SUITE_HUB = {
    available: true,
    catalog: () => catalog.slice(),
    missing: () => catalog.filter(x => !x.preset && stateOf(x) === ST.MISS).map(x => x.name),
    open: () => { const d = document.querySelector('.rsh-drawer'); if (d) d.click(); }
};

jQuery(async () => {
    console.log('[Suite Hub] loaded');
    loadSettings();
    // Repair a profile saved by an older build before any extension reads it.
    normalizeShared();
    // English by default, on purpose: this panel is the first thing a stranger sees,
    // and guessing wrong at the language is a worse first impression than one click.
    mount();
    lateSuiteLang();
    await loadFolders();
    const got = await fetchCatalog();
    catalog = got.list;
    if (!got.remote) console.warn('[Suite Hub] ' + t('offline'));
    render();
    await firstRun();
    // The first check runs on its own, so the first time someone opens the panel
    // the answers are already there.
    checkAll(false);
});
