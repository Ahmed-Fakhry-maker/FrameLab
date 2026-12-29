// The cover letters that go with a CV, one for each job. They take their name, contact details, and
// look from the CV, so only what is different about each job is filled in here.
import { t } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, FileText, Plus, Sparkles, Trash2 } from "lucide-react";
import { LETTER_LIMIT } from "./cv";
import type { Body, Cv, Letter } from "./cv";
import type { Edit, Target } from "./CvForm";
import { TextField } from "./CvFields";
import { evidence, evidenceSentence, firstSentence, greetingOf, lastSentence, letterFindings, letterName, newLetter, nextLetter, signOffOf, withParagraph } from "./cvLetter";
import { RichText } from "./RichText";
import { useWriting, writingOn } from "./useWriting";
import { letterAsk, saidIn } from "./writing";
import { WritingHelp } from "./WritingHelp";
import { ADVERT_LIMIT } from "../server/rules.js";

/** A first draft from the CV. The advert is pasted here on purpose: the one in Finish is promised to stay on the device. */
function LetterDraft({ cv, letter, onUse, notify }: { cv: Cv; letter: Letter; onUse: (text: Body) => void; notify: (text: string) => void }) {
  const [open, setOpen] = useState(false), [advert, setAdvert] = useState(""), { help, start, close } = useWriting(), button = useRef<HTMLButtonElement>(null);
  const write = () => {
    const ask = letterAsk(cv, letter, advert);
    if (!ask) { notify(t("Fill in your CV first. The letter is written from it.")); return; }
    void start(ask, { kind: "letter", before: saidIn(letter.text) });
  };
  return (
    <div className="letter-draft">
      <button ref={button} type="button" className="panel-export-button" aria-expanded={open} onClick={() => { if (open) close(); setOpen(!open); }}><Sparkles size={14} />{t("Draft this letter with AI")}</button>
      {open && <>
        <label className="stacked-field">{t("Job advert (optional)")}
          <textarea className="cv-advert" rows={4} maxLength={ADVERT_LIMIT} dir="auto" value={advert} onChange={(event) => setAdvert(event.target.value)} /></label>
        <p className="link-note">{t("Your CV’s text, the job above, and this advert are sent to write the draft. Your name, contact details, and photo are left out.")}</p>
        <button type="button" className="panel-export-button writing-start" onClick={write}>{t("Write a draft")}</button>
        <WritingHelp help={help} body={letter.text} onAgain={write} onClose={() => { close(); button.current?.focus(); }}
          onUse={(text) => { close(); setOpen(false); onUse(text); notify(t("Suggestion used. Undo brings your words back.")); }} />
      </>}
    </div>
  );
}

function LetterForm({ cv, letter, us, edit, notify, onNext, onRemove }: {
  cv: Cv; letter: Letter; us: boolean; edit: Edit; notify: (text: string) => void; onNext: () => void; onRemove: () => void;
}) {
  const change = (values: Partial<Letter>, key?: string) => edit((now) => ({ ...now, letters: now.letters?.map((item) => (item.id === letter.id ? { ...item, ...values } : item)) }), key && `${letter.id}-${key}`);
  const add = (words: string) => change({ text: withParagraph(letter.text, words) });
  const said = (letter.text?.lines ?? []).map((line) => line.map(({ text }) => text).join("")).join("\n");
  const opening = firstSentence(letter, cv.language), closing = lastSentence(cv.language), points = evidence(cv).map((item) => ({ ...item, sentence: evidenceSentence(item, cv.language) })).filter(({ sentence }) => !said.includes(sentence));
  const findings = letterFindings(cv, letter);
  return <>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("The job")}</h2></div>
      <div className="cv-pair">
        <TextField label={t("Job title in the advert")} field="letter/role" value={letter.role ?? ""} placeholder={t("Operations manager")} onChange={(role) => change({ role }, "role")} />
        <TextField label={t("Company")} field="letter/company" value={letter.company ?? ""} onChange={(company) => change({ company }, "company")} />
      </div>
      <TextField label={t("Who will read it (optional)")} field="letter/recipient" value={letter.recipient ?? ""} placeholder={t("Ms Patel, or Hiring team")} onChange={(recipient) => change({ recipient }, "recipient")} />
      <label className="stacked-field">{t("Address (optional)")}
        <textarea className="cv-advert cv-address" rows={2} maxLength={400} dir="auto" value={letter.address ?? ""} onChange={(event) => change({ address: event.target.value }, "address")} /></label>
      <TextField label={t("Date")} field="letter/date" type="date" value={letter.date ?? ""} onChange={(date) => change({ date: date || undefined }, "date")} />
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("The letter")}</h2></div>
      <TextField label={t("Greeting")} field="letter/greeting" value={letter.greeting ?? ""} placeholder={greetingOf({ ...letter, greeting: undefined }, cv)} onChange={(greeting) => change({ greeting }, "greeting")} />
      {writingOn() && <LetterDraft cv={cv} letter={letter} notify={notify} onUse={(text) => { change({ text }); document.querySelector<HTMLElement>('[data-field="letter/text"]')?.focus(); }} />}
      <RichText label={t("What you want to say")} value={letter.text} field="letter/text" describedBy="letter-hints" notify={notify} onChange={(text) => change({ text }, "text")} />
      <div id="letter-hints" className="letter-hints">
        <h3>{t("Start")}</h3>
        <p>{t("Say which job this is, and one thing you have done that suits it.")}</p>
        {opening && !said.includes(opening) && <button type="button" onClick={() => add(opening)}><Plus size={14} />{opening}</button>}
        <h3>{t("Show it")}</h3>
        <p>{t("Choose one or two results that match the advert, and say how you got them. Then say why this company.")}</p>
        {points.slice(0, 3).map(({ sentence }) => <button type="button" key={sentence} onClick={() => add(sentence)}><Plus size={14} />{sentence}</button>)}
        <h3>{t("Finish")}</h3>
        <p>{t("Thank them, and say you would like to talk.")}</p>
        {!said.includes(closing) && <button type="button" onClick={() => add(closing)}><Plus size={14} />{closing}</button>}
      </div>
      <TextField label={t("Closing words")} field="letter/signOff" value={letter.signOff ?? ""} placeholder={signOffOf({ ...letter, signOff: undefined }, cv, us)} onChange={(signOff) => change({ signOff }, "signOff")} />
      <p className="link-note">{t("Your name, contact details, and design come from the CV. Change them there, and every letter follows.")}</p>
    </section>
    <section className="properties-section">
      <div className="section-heading"><h2>{t("Before you send it")}</h2></div>
      {findings.length ? <ul className="cv-notices">{findings.map(({ text }) => <li key={text}><span>{text}</span></li>)}</ul> : <p className="link-note">{t("Nothing stands out. Read it once more, out loud if you can.")}</p>}
      <div className="flat-actions">
        <button type="button" className="panel-export-button" onClick={onNext} disabled={(cv.letters?.length ?? 0) >= LETTER_LIMIT}><Copy size={14} />{t("Use for another job")}</button>
        <button type="button" className="panel-export-button" onClick={onRemove}><Trash2 size={14} />{t("Delete letter")}</button>
      </div>
    </section>
  </>;
}

export function CvLetters({ cv, us, open, onOpen, edit, target, notify }: {
  cv: Cv; /** Printed on US Letter paper. */ us: boolean; open: string | null; onOpen: (id: string | null) => void; edit: Edit; target: Target | null; notify: (text: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null), wanted = useRef<string | null>(null), letters = cv.letters ?? [], letter = letters.find(({ id }) => id === open);
  // Someone clicked a part of the letter, or opened one.
  useEffect(() => { if (target?.field.startsWith("letter/")) wanted.current = target.field; }, [target]);
  useEffect(() => {
    if (!wanted.current) return;
    const field = root.current?.querySelector<HTMLElement>(`[data-field="${CSS.escape(wanted.current)}"]`);
    if (!field) return;
    wanted.current = null;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: "center" });
  });
  const add = (added: Letter, note?: string) => {
    edit((now) => ({ ...now, letters: [...now.letters ?? [], added] }));
    wanted.current = "letter/role";
    onOpen(added.id);
    if (note) notify(note);
  };
  const remove = ({ id }: Letter) => {
    edit((now) => { const { letters: all, ...rest } = now, left = all?.filter((item) => item.id !== id); return left?.length ? { ...rest, letters: left } : rest; });
    onOpen(null);
    notify(t("Letter deleted. Undo brings it back."));
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".letter-new")?.focus());
  };
  if (letter) return (
    <div ref={root}>
      <button type="button" className="text-button letter-back" onClick={() => { onOpen(null); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-letter="${CSS.escape(letter.id)}"]`)?.focus()); }}><ArrowLeft size={14} />{t("All letters")}</button>
      <LetterForm key={letter.id} cv={cv} letter={letter} us={us} edit={edit} notify={notify} onNext={() => add(nextLetter(letter), t("This copy is for a new job. Fill in the job, then check what the letter says."))} onRemove={() => remove(letter)} />
    </div>
  );
  return (
    <div ref={root}>
      <section className="properties-section">
        <div className="section-heading"><h2>{t("Cover letters")}</h2></div>
        <p className="link-note">{t("Write one for each job. Every letter matches your CV, and follows it when you change your details or template.")}</p>
        {letters.length > 0 && <ul className="letter-list">{letters.map((item) => (
          <li key={item.id}><button type="button" data-letter={item.id} onClick={() => onOpen(item.id)}><FileText size={16} /><span>{letterName(item)}</span></button></li>
        ))}</ul>}
        {letters.length < LETTER_LIMIT && <button type="button" className="panel-export-button letter-new" onClick={() => add(newLetter())}><Plus size={14} />{t("New letter")}</button>}
      </section>
    </div>
  );
}
