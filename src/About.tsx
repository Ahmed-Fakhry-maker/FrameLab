import { Download, ExternalLink, Flower, Keyboard } from "lucide-react";

const links = [
  ["Privacy", "/privacy.html"],
  ["Licenses and credits", "/credits.html"],
  ["Report a problem", "https://github.com/Ahmed-Fakhry-maker/FrameLab/issues"],
] as const;
/** What FrameLab is, where work is kept, and where to find help. */
export function About({ onDownload, onShortcuts }: { onDownload: () => void; onShortcuts: () => void }) {
  return <>
    <div className="modal-icon"><Flower size={26} /></div>
    <h2>About FrameLab</h2>
    <p>Version {__APP_VERSION__}. Professional CVs and cover letters, made in your browser with no account. Posters, slides, and other designs are here too.</p>
    <div className="about-note">
      <strong>Your work is saved only in this browser.</strong>
      <p>Nothing you make is uploaded. Clearing this site's data deletes your project, so download a copy of anything you want to keep or move to another device.</p>
      <p><strong>Using Safari, on a Mac, iPhone, or iPad?</strong> Safari can delete this site's data if you don't open FrameLab for 7 days. On iPhone and iPad, adding FrameLab to your Home Screen avoids this, but FrameLab on the Home Screen starts empty: download a copy in Safari first, then open it there. Either way, download a copy of work you want to keep.</p>
      <button className="small-button primary" onClick={onDownload}><Download size={15} />Download project</button>
    </div>
    <div className="about-links">
      <button onClick={onShortcuts}><Keyboard size={16} />Keyboard shortcuts</button>
      {links.map(([name, href]) => <a key={href} href={href} target="_blank" rel="noreferrer"><ExternalLink size={16} />{name}</a>)}
    </div>
  </>;
}
