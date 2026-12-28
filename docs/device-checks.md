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

The phone steps cover what can be read from the page: the email and phone fields ask for an email keyboard and a number pad (phone step 2); **See the page** and **Back to the form** work, and turned sideways nothing scrolls sideways or overlaps (step 4); and the Arabic form runs right to left, with the email field kept left to right (step 8).

The reader steps check what a screen reader is given, the browser's accessibility tree, not what it says aloud:
1. The landing page has a main heading and a **Create my CV** link.
2. The editor's headings are "CV editor", then Contact details, Profile, Experience, Education, and Skills.
3. Each contact field has a name. A link typed as "sam" is marked invalid, and its name includes "This is not a whole web address yet."
4. **What you did** is a multi-line text box. Bold is in the markup, and the Bold button reports itself pressed.
5. Arrow keys move between the four steps.
6. The text a system reads follows the CV's order.
7. Escape from My CVs puts focus back on the project menu's button.

There were no console errors. Firefox once reported "Image corrupt or truncated" when the script left the landing page before an image had loaded; leaving any page mid-load gives the same kind of error for fonts, and with time to load it never appears.

## Still needs a person

The live-site checks above leave only what needs real hands, real ears, or Safari itself. In the steps below, that is:
- the field staying above the keyboard (step 2);
- selecting a word with a finger and tapping **B** (step 3);
- sharing the PDF to another app (step 6);
- closing the browser completely (step 7);
- the Home Screen backup (step 9);
- whether the screen reader's speech makes sense (all seven reader steps).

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
