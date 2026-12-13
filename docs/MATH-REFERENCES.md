# Glossary

The Glossary holds reusable terms, formulas and people for any subject. A linked word in a lesson or post opens a preview card that leads to the full entry. In code the entries are still the `ohmylms-reference` post type, so existing links keep working.

## Link or create a term while writing a lesson

1. In the lesson editor, type `[[` and start typing the name.
2. Choose a term from the list and press Enter. In lessons, `[[` suggests glossary terms instead of WordPress's page links; the link button still finds pages.
   Typing the closing `]]` does the same without the list: it links the term with that name (ignoring capitals), or creates a draft when there is none. Pasted `[[name]]` text is left as it is.
3. If there is no such term, choose **Create "name"**. It is saved as a draft, linked, and opened in the **Glossary term** side panel.
4. Write the **Meaning** and choose **Publish**. Until the term is published, students see plain text.

**Used in** lists the content that links the term, taken from what has been saved. It appears in the side panel and in the term's own editor.

Creating a term needs permission to edit pages, and publishing needs permission to publish pages.

## Write a full entry

1. In WordPress admin, go to **OhMyLMS → Courses → Glossary → Add term**.
2. Add a title and write the full explanation in the editor. The **Excerpt** is the meaning shown on the card. When it is empty, the card takes a short plain-text summary from the entry.
3. In **Term details**, choose **Term**, **Formula**, or **Person**.
   - For a formula, enter the expression in **Equation in LaTeX (formulas)**, for example <code>x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}</code>. With MathLive disabled, it is shown as text.
   - For a person, set a **Featured image** to show a portrait on the card.
4. Optionally enter a **Source URL**. It appears as **Source** on the full entry.

## Link from selected words

1. Select the words, then click **Glossary term** (the book) in the block toolbar.
2. Search for a published term and choose **Apply link**.
3. With the cursor in a linked word, **Edit term** in the toolbar opens the term in the side panel. To change the link, click the book and pick another term or **Remove term link**.

Draft, private, and password-protected entries are excluded from previews. In a browser without popover support, the link goes directly to the full entry.

See [MathLive](MATHLIVE.md) for equation rendering.
