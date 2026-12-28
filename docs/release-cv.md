# Release note: the CV release

Written 28 December 2026 for module 1.2.4 of the [next plan](NEXT-PLAN.md). It goes into the pull request from `cv-data` into `main` (module 1.3.1).

## What people get

FrameLab becomes a website for making a professional CV and its cover letters. It is still free, needs no account, and keeps every CV in the browser.

- **A start page at `/`.** One button, "Create my CV", reaches an editable CV in two clicks. A template gallery has 22 CVs, each with a matching cover letter, filtered by industry, career stage, and ATS-friendly. My CVs lists, renames, copies, and deletes CVs, and reminds people to download a backup.
- **Fill in once, change the look freely.** A CV is now content, not loose text boxes. Any CV can be shown in any of 28 templates, in one undo step, and runs onto a second or third page by itself. "Fit to one page" shrinks the text, but never below a readable size.
- **A form beside a live page.** Content, Design, Letters, and Finish steps. Clicking words on the page opens their field. Entries can be added, copied, hidden, moved by dragging or by keyboard, and written with bullets, bold, italic, and links. It works at 390 px wide and with a keyboard only.
- **Checks on the person's own CV.** Contact details, headings, dates, pictures, and columns that tracking systems trip on; results without numbers, repeated verbs, long bullets, leftover sample words, and date gaps; length advice by career stage; and the words of a pasted job advert that the CV lacks. Each finding opens its field. There is no made-up "ATS score".
- **Cover letters** that take the name, contact details, and design from the CV and follow its changes, with several letters per CV.
- **Downloads:** PDF with selectable text, headings, language, and links; Word (`.docx`); plain text for online forms; JSON Resume; and the CV and letter together.
- **Import** from a PDF, a Word file, an older FrameLab CV, or JSON Resume, with a review step. Anything that can't be placed goes to "Unsorted".
- **Arabic CVs,** right to left, with Arabic fonts, and real Arabic text in the PDF that can be searched and copied. The CV form is translated into Arabic.
- **The design editor stays,** at `/editor/`, as "Customize freely" for a CV and under "More tools" for posters, slides, whiteboards, documents, and spreadsheets. Older projects open unchanged.

## Never roll back after this release

Older versions of FrameLab don't know CV pages. They refuse a whole project that holds one, without changing it, so a saved project would look damaged to anyone who opened it after a rollback. Once this release is live, **don't roll the site back to an earlier version** in Vercel. Fix forward instead. The project format stays at version 2.

## Known limits

- The Arabic wording has not yet been read by a native speaker (next plan 1.2.1).
- Word files open in Word and in Google Docs, with headings, bullets, bold, dates, and links intact.
- Real phones and screen readers are still to be checked by a person (next plan 1.1). Chrome, Firefox, and Safari's engine pass on a computer, including phone sizes ([device checks](device-checks.md)).
- Arabic words inside an English CV are a picture with searchable words over it in PDFs.
- Photos are not imported from PDF or Word files.
- The start page, menus, and the other tools stay in English.
