# Browser, phone, and screen reader checks

Written 27 December 2026, for module 11 of the [CV plan](CV-PLAN.md): real phones, Safari, Firefox, and a screen reader. It records what was checked on a Windows computer, what that found, and what still needs a person.

## Checked on a computer

A script walked through the CV journey on the production build, the way a person does: the landing page, the start page, an empty CV, contact details, a job with two bullet points, a bold word, a new template, a letter, the PDF text view, all four downloads, reloading, importing the downloaded PDF, My CVs, and an Arabic CV. Every field was typed key by key.

| Browser | Screen | Result |
| --- | --- | --- |
| Chrome 159 | Desktop, and a Pixel 7 with touch | All steps pass, no console errors |
| Firefox 162 | Desktop, and 390 px wide | All steps pass after the bold fix below, no console errors |
| WebKit 27.2, Safari's engine | Desktop, and an iPhone 15 with touch | All steps pass, no console errors |

The Arabic CV draws the same in Chrome, Firefox, and WebKit. On the phone sizes, nothing scrolls sideways and every control in the form is at least 44 px high.

Windows has no Safari, so Safari was checked with Playwright's WebKit for Windows: the engine that lays out, draws, and runs pages in Safari 27.2. It is not Safari itself: it has no on-screen keyboard, it does not apply Safari's rules for deleting saved data, and it does not handle focus and the Tab key the way a Mac does. The iPhone checks below cover those.

Accessibility was checked with axe-core 4.14 (WCAG 2.2 A and AA, and best practice) on the landing page, start page, gallery, a template page, every step of the editor, My CVs, and Import: light and dark, desktop and phone, Chrome, Firefox, and WebKit, and the Arabic editor. After the fixes below, nothing fails. Every control reached with Tab shows a focus ring. My CVs and Import take focus, keep it inside, close with Escape, and give focus back.

### Fixed

- **Bold did nothing in Firefox.** The text box used weight 450, which Firefox counts as bold, so Bold took bold away, from both the button and Ctrl B, and the button looked pressed on plain words. The box is now weight 400, drawn at 450 like the rest of the app.
- **"Go there" buttons were named "Go to: …".** People using voice control say the words they see, so each name now starts with them: "Go there: …", "Open Design: …".
- **Focus was lost after closing My CVs or Import** opened from the project menu, because the menu had already closed. Focus now goes back to the menu's button.
- **The CV editor had no headings for screen readers.** It now has a main heading, "CV editor", which the screen shows to no one. Sections are level 2 headings and entries level 3, so a screen reader can jump between them, as in the other steps. The main area is called "CV editor", not "Design editor".
- **The About page did not say that FrameLab on an iPhone's Home Screen starts empty.** Apple keeps a Home Screen web app's data apart from Safari's ([WebKit bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849)), so work made in Safari has to be moved with a downloaded copy.

### Decided against

**Asking the browser to keep the data (`navigator.storage.persist()`).** Safari tabs answer no ([WebKit bug 271401](https://bugs.webkit.org/show_bug.cgi?id=271401)), it is unclear whether a yes would stop Safari's 7-day deletion, and Firefox would interrupt people with a permission question. The Safari warning and the backup reminders in My CVs stay the way to keep work safe.

## Checked again on the live site

On 28 December 2026, after the release, scripts ran the person's steps below on https://frame-lab-gold.vercel.app, as far as a script can go.

| Browser | Screen | Journey (17 steps) | Phone and reader steps |
| --- | --- | --- | --- |
| Chrome 159 | Pixel 7 with touch | 17 of 17 | 10 of 10 |
| WebKit 27.2 | iPhone 15 with touch | 17 of 17 | 10 of 10 |
| Chrome 159 | Desktop | | 7 of 7 reader steps |
| Firefox 162 | Desktop | | 7 of 7 reader steps |

The phone steps cover what can be read from the page: the email and phone fields ask for an email keyboard and a number pad (phone step 2); **See the page** and **Back to the form** work, and turned sideways nothing scrolls sideways or overlaps (step 4), though the form had too little room, as described below; and the Arabic form runs right to left, with the email field kept left to right (step 8).

The reader steps check what a screen reader is given, the browser's accessibility tree, not what it says aloud:
1. The landing page has a main heading and a **Create my CV** link.
2. The editor's headings are "CV editor", then Contact details, Profile, Experience, Education, and Skills.
3. Each contact field has a name. A link typed as "sam" is marked invalid, and its name includes "This is not a whole web address yet."
4. **What you did** is a multi-line text box. Bold is in the markup, and the Bold button reports itself pressed.
5. Arrow keys move between the four steps.
6. The text a system reads follows the CV's order.
7. Escape from My CVs puts focus back on the project menu's button.

There were no console errors. Firefox once reported "Image corrupt or truncated" when the script left the landing page before an image had loaded; leaving any page mid-load gives the same kind of error for fonts, and with time to load it never appears.

A second run the same evening scripted each of the nine phone steps in turn, on a Pixel 7 in Chrome 159 and an iPhone 15 in WebKit 27.2. It selected a word and tapped **B** with a touch, closed the browser and opened it again on the same profile, and opened the downloaded backup in a browser with nothing saved, the way the Home Screen app starts. All nine passed on both phones, and the seven reader steps passed on the iPhone too.

### Fixed: too little room when turned sideways

The first run checked only that nothing overlapped when the phone was turned sideways, so it called the phone steps clean. Measured, the form had too little room:
- The header, toolbar, steps, page count, and page strip stayed on screen and took about 250 px.
- That left the form 108 px of a Pixel 7's 360 px, 91 px of an iPhone 15's 343 px, and 75 px of an iPhone SE's 320 px.
- A keyboard sideways takes about half the height, which covered the form completely, so the field being typed in could not be seen.

On screens 500 px tall or less, the CV editor now scrolls as one page. The bars scroll away with it, the form gets the whole screen, and the browser can keep the field being typed in above the keyboard. When the form and the pages sit side by side, the pages stay in view while the form scrolls. Moving to another step brings that step's top into view. The `cveditor` acceptance section checks this at 844 × 390. The form gets at least 300 px there, and the field being typed in stays visible with the screen halved. The check fails on the layout before the fix, where the form got 140 px.

With the fix, turned sideways, the form gets the following room:
- 298 px of an iPhone 15's 343 px, 275 of an iPhone SE's 320, and 335 of an iPhone 15 Pro Max's 380, in WebKit;
- 315 px of a Pixel 7's 360, and 275 of a Galaxy S9+'s 320, in Chrome;
- 347 px of 390 in Firefox.

On each, the name, email, and phone fields stay in view with nothing over them when a keyboard takes half the height. WebKit on Windows does not scroll a field into view when it takes focus, which Safari does when its keyboard opens, so there the check scrolls the field into view itself. Taller screens are unchanged. A short window wider than 900 px keeps the pages beside the form, and they stay in view while the form scrolls.

### Noted, not changed

- On the landing page, a screen reader reads **Create my CV** twice in a row: the link in the header, then the main one. Both go to the same page.
- A web address that is not finished is read as part of the field's name ("Web address This is not a whole web address yet."), not as a separate description. It is still read, and the field is marked invalid.
- NVDA announces each step tab twice when the arrow keys move to it, for example "Design tab selected 2 of 4" twice. Nothing is missed, but it is said twice.

## Heard with NVDA

On 29 December 2026, NVDA 2026.3.3 listened while a script went through the seven reader steps in Chrome 159 on the live site. NVDA ran with its "No speech" voice, and its log recorded every word it would have said. The script moved focus the way Tab and the arrow keys do. Keys sent through the browser reach the page but not NVDA, so NVDA's own commands could not be used.

| Reader step | What NVDA said | Result |
| --- | --- | --- |
| 1 · Landing page | "FrameLab: make a professional CV in your browser, document … main landmark … Create my CV, link" | **Create my CV** passes. The silent voice made NVDA stop reading the page early, so the main heading was not spoken |
| 2 · Editor headings | "CV editor, main landmark", and "Experience, button, expanded, heading level 2" | Headings come with their levels. The headings list (Insert + F7) was not tried |
| 3 · Contact details | "Full name, edit, blank", "Email, edit", "Phone, edit", "City and country, edit"; for "sam": "Web address This is not a whole web address yet., edit, invalid entry, sam" | Pass |
| 4 · What you did | "What you did, edit, multi line"; selecting a word: "people selected" | The box passes. Bold was not announced: NVDA reports bold only with font attributes turned on, which is off by default, and the cursor could not be moved over the word through NVDA |
| 5 · Steps by arrow keys | "Content tab, selected, 1 of 4" through "Finish tab, selected, 4 of 4" | Pass, each said twice (see above) |
| 6 · Text a system reads | "Text in your PDF, region. Experience, Cut reply time, Trained six people" | Pass, in the CV's order |
| 7 · My CVs, then Escape | "My CVs, dialog … Close dialog, button", then after Escape: "Project menu, button, collapsed" | Pass |

Later that night, a second run covered the three parts the first could not hear. NVDA used its normal voice, which reads a whole page when it loads, and had font attributes turned on. A small NVDA add-on, kept only for the test and deleted afterwards, wrote to NVDA's log the headings NVDA found in the page. That is the list Insert + F7 shows.

| Reader step | What NVDA said | Result |
| --- | --- | --- |
| 1 · Landing page | "main landmark, heading, level 1, bold, Write your CV once. Give it the right look." | Pass |
| 2 · Editor headings | Read on load: "CV editor, main landmark, heading, level 1, CV editor" and "heading, level 2, button, expanded, Contact details". Its headings list: CV editor, Contact details, Profile, Experience, Education, Skills | Pass |
| 4 · What you did | With the cursor in the bold word: "What you did, edit, multi line, Trained six, bold, people" | Pass |

In both runs NVDA stalled for a few seconds, once for 25, while Chrome loaded a page, and Chrome waited for it. Its log shows the stall inside NVDA's own handling of Windows events. This computer had 1.7 GB of memory free, and the editor gives a screen reader little to read: about 150 items in Chrome's accessibility tree, against about 310 on the landing page.

## Still needs a person

The live-site checks above leave only what needs real hands, real ears, or Safari itself. In the steps below, that is:
- the field staying above the keyboard (step 2), and again with the phone turned sideways, once the fix above is live (step 4);
- selecting a word with a finger and tapping **B** (step 3);
- sharing the PDF to another app (step 6);
- closing the browser completely (step 7);
- the Home Screen backup (step 9);
- VoiceOver on the iPhone (all seven reader steps).

These need about half an hour.

**Open the site at an https address**, such as the live site. A plain `http://` address on the local network, such as `vite preview --host`, is not secure, so the browser turns off things the editor needs, like `crypto.randomUUID()`, and the checks fail for the wrong reason.

### On an iPhone (Safari) and an Android phone (Chrome)

1. Tap **Create my CV** and pick a template: an empty CV opens.
2. Type a name, an email address, a phone number, and a city. The email field shows a keyboard with @, the phone field a number pad, and the field being typed in stays above the keyboard.
3. Add a job with two bullet points. Select a word and tap **B**: it turns bold, and stays bold on the page.
4. Tap **See the page**, then **Back to the form**. Turn the phone sideways: nothing overlaps.
5. In **Design**, choose another template: the words stay.
6. In **Finish**, download the PDF. It opens, its text can be selected, and it can be shared to another app.
7. Close the browser completely and open the site again: the CV is still there.
8. On the start page, set **Language of the CV** to Arabic, then repeat steps 2 to 4 in Arabic: the form and the page run from right to left.
9. iPhone only: in Safari, open **My CVs** and download a backup. Add FrameLab to the Home Screen, open it from there, and open the backup: the CV appears.

### With a screen reader

Use NVDA (free) or Narrator (Ctrl + Windows + Enter) with Firefox or Chrome on Windows, and VoiceOver on the iPhone. With Safari on a Mac, Tab skips buttons and links unless **Press Tab to highlight each item on a webpage** is on in Safari's Advanced settings; Option + Tab reaches them either way.

1. On the landing page, the main heading and the **Create my CV** button are read out.
2. In the editor, list the headings (NVDA: Insert + F7): "CV editor", then the CV's sections.
3. Move through **Contact details** with Tab: each field says its name. Add a link, type only "sam", move on, and come back: the field says what is wrong.
4. Open **Experience** and add a job. In **What you did**, type two lines and make one word bold: the box is read as an editable text box, and bold is announced.
5. Move between **Content**, **Design**, **Letters**, and **Finish** with the arrow keys.
6. In **Finish**, press **See the text a system reads**: the text is read in the same order as the CV.
7. Open **My CVs** from the project menu, then press Escape: you are back on the project menu's button.

Write down anything that is read in a confusing order, not read at all, or read twice.
