// Shares a CV by link. The CV goes inside the link, after the #, so it never reaches a server.
import { t } from "./i18n";
import { useState } from "react";
import { Link2 } from "lucide-react";
import { readCv, writeCv } from "./cv";
import type { Cv } from "./cv";
import type { Page } from "./schema";
import { SHARE_LIMIT, shareLink } from "./share";

export function CvShare({ cv, beforeExport, notify }: {
  cv: Cv; /** Save what was just typed, and give back the page with it. */ beforeExport: () => Page; notify: (text: string) => void;
}) {
  const [made, setMade] = useState<{ words: string; link?: string; problem?: string } | null>(null), [busy, setBusy] = useState(false), words = writeCv(cv);
  // A link holds the CV as it was. After a change, it is out of date and no longer shown.
  const { link, problem } = made?.words === words ? made : {};
  const copy = async () => {
    setBusy(true);
    try {
      const page = beforeExport(), shared = await shareLink(location.origin, readCv(page.json), page.width === 816 ? "letter" : "a4");
      if (shared.length > SHARE_LIMIT) {
        setMade({ words, problem: t("This CV is too long for a link: {0} characters, and a link can have {1}. Send the PDF instead, or make the CV shorter.", shared.length.toLocaleString(), SHARE_LIMIT.toLocaleString()) });
        return;
      }
      setMade({ words, link: shared });
      try { await navigator.clipboard.writeText(shared); notify(t("Link copied. Paste it where you want to share your CV.")); }
      catch { notify(t("Copy the link below to share your CV.")); }
    } catch { setMade({ words, problem: t("The link could not be made. Please try again.") }); }
    finally { setBusy(false); }
  };
  return (
    <section className="properties-section cv-share">
      <div className="section-heading"><h2>{t("Share by link")}</h2></div>
      <p className="link-note">{t("Anyone with the link can read your CV and download it. The CV is inside the link itself, so FrameLab's server never receives it.")}</p>
      <p className="link-note">{t("Your photo and cover letters stay on this device. If you change your CV, copy a new link.")}</p>
      <button type="button" className="panel-export-button" data-share="copy" disabled={busy} aria-busy={busy} onClick={() => void copy()}><Link2 size={14} />{t("Copy a link to this CV")}</button>
      {problem && <p className="field-error" role="alert">{problem}</p>}
      {link && <>
        <label className="stacked-field">{t("Your link")}
          <input type="text" readOnly dir="ltr" value={link} data-share="link" onFocus={(event) => event.target.select()} /></label>
        <a className="text-button" href={link} target="_blank" rel="noopener noreferrer">{t("Open the link")}</a>
      </>}
    </section>
  );
}
