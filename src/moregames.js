// "More Games" butonları (menü, oyun alanı, duraklatma menüsü).
// Portallar (GameDistribution, Y8) oyun içinde dışarı giden bağlantıya izin vermez. Bu modül
// main.js'ten yalnızca kendi site build'inde (VITE_PORTAL === 'none') dinamik olarak yüklenir;
// portal build'lerine ne işaretlemesi, ne metni, ne stili, ne de adresi girer.
import './moregames.css';
import { getLang, onLangChange } from './i18n.js';
import { audio } from './audio.js';

const URL = 'https://www.happykidgames.com';

const LABEL = {
  en: 'More Games',
  tr: 'Daha Fazla Oyun',
  ru: 'Больше игр',
  ar: 'المزيد من الألعاب',
  pt: 'Mais jogos',
  de: 'Mehr Spiele',
  fr: 'Plus de jeux',
};

const ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">' +
  '<rect x="3" y="3" width="8" height="8" /><rect x="13" y="3" width="8" height="8" />' +
  '<rect x="3" y="13" width="8" height="8" /><rect x="13" y="13" width="8" height="8" /></svg>';

function link(className, withText) {
  const a = document.createElement('a');
  a.className = className;
  a.href = URL;
  a.target = '_blank';
  a.rel = 'noopener';
  a.innerHTML = withText ? `${ICON}<span></span>` : ICON;
  a.addEventListener('click', () => {
    audio.play('click');
    a.blur();
  });
  return a;
}

export function initMoreGames() {
  const links = [];
  // ana menü: oynat butonunun altı
  const start = document.getElementById('start-btn');
  if (start) links.push(start.insertAdjacentElement('afterend', link('btn more-games', true)));
  // oyun alanı: sağ üstteki buton sütunu
  const hud = document.querySelector('.hud-buttons');
  if (hud) {
    const a = link('icon-btn more-games-icon', false);
    a.id = 'more-games-hud';
    hud.appendChild(a);
    links.push(a);
  }
  // duraklatma menüsü: "Karargâha dön"ün altı
  const hq = document.querySelector('#pause [data-action="menu"]');
  if (hq) links.push(hq.insertAdjacentElement('afterend', link('btn more-games', true)));

  const relabel = () => {
    const text = LABEL[getLang()] || LABEL.en;
    for (const a of links) {
      const span = a.querySelector('span');
      if (span) span.textContent = text;
      else {
        a.title = text;
        a.setAttribute('aria-label', text);
      }
    }
  };
  relabel();
  onLangChange(relabel);
}
