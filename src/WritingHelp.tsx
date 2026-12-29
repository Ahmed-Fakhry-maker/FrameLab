// A suggestion next to the words it is for. Nothing changes until someone chooses to use it.
import { t } from "./i18n";
import { useEffect, useId, useRef } from "react";
import type { Body } from "./cv";
import type { Help } from "./useWriting";
import { losesStyle, problemText, withSuggestion } from "./writing";

const FEW = 5;
export function WritingHelp({ help, body, onUse, onAgain, onClose }: {
  help: Help | null; /** The text as it is now. */ body: Body | undefined; onUse: (body: Body) => void; onAgain: () => void; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null), id = useId(), reply = help?.reply;
  useEffect(() => {
    // Someone waiting at the button is taken to the answer. Someone who went on typing is not moved.
    const at = document.activeElement;
    if (reply && (at === document.body || at?.closest(".writing, .writing-start"))) box.current?.focus();
  }, [reply]);
  const text = reply && "text" in reply ? reply.text : null, next = help && text !== null ? withSuggestion(body, help.spot, text) : null, stale = text !== null && !next;
  const language = help?.ask.language, again = !stale && (text !== null || (reply && "error" in reply && reply.error === "unavailable"));
  return (
    <div ref={box} className="writing" hidden={!help} role="group" aria-label={t("Suggestion")} aria-describedby={text !== null && !stale ? id : undefined} tabIndex={-1}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
      <p role="status">{!help ? "" : !reply ? t("Writing a suggestion…") : "error" in reply ? problemText(reply)
        : stale ? t("Your text has changed since this was written, so it no longer fits. Ask again if you still want help.") : t("Suggestion ready. Nothing changes until you use it.")}</p>
      {help && text !== null && !stale && <>
        {help.spot.before && <><h4>{t("Before")}</h4><div className="writing-text" dir="auto" lang={language}>{help.spot.before}</div></>}
        <h4>{t("After")}</h4><div id={id} className="writing-text writing-new" dir="auto" lang={language}>{text}</div>
        {losesStyle(body, help.spot) && <p>{t("Bold, italic, and links in these words will be lost.")}</p>}
        <p>{t("Check that every fact is true before you use it.")}{"left" in reply! && reply.left <= FEW ? ` ${t("Suggestions left today: {0}.", reply.left)}` : ""}</p>
      </>}
      {help && <div className="writing-actions">
        {next && <button type="button" className="writing-use" onClick={() => onUse(next)}>{t("Use this")}</button>}
        {again && <button type="button" onClick={onAgain}>{t("Try again")}</button>}
        <button type="button" onClick={onClose}>{!reply ? t("Cancel") : next ? t("Keep mine") : t("Close")}</button>
      </div>}
    </div>
  );
}
