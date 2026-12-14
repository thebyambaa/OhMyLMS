# Curriculum

**OhMyLMS > Skills** (`admin.php?page=ohmylms-curriculum`) is one place for the curriculum and its skills. It shows one row of links:

| Link | Address | Also holds |
| --- | --- | --- |
| All skills | `tab=tools` | **Where used** on each skill (`section=mappings`) |
| Curriculum | `tab=workspace` | **Compare syllabuses** (`view=compare`) |
| Skill map | `tab=tools&section=skill-map` | **Arrange skills** (`section=placement`) |
| Review | `tab=tools&section=provenance` | AI history (`section=ai-runs`); the link shows how many skills wait |
| Setup | `tab=tools&section=subjects` | Subject profiles |

**Create quiz from skills** (`section=assessments`) is opened from the Quizzes screen. Every earlier address still opens.

## Curriculum (the workspace)

The first tab (`tab=workspace`, app route `/curriculum`) is a single screen:

- **Left: the tree.** Curricula (syllabuses, subjects, roadmaps), their topics and groups, with what each holds ("24 skills · 2 courses"). Search keeps the matches and their parents on screen. The top level starts open, deeper levels start closed, and the open item's parents open by themselves. **Add** starts a new top-level item.
- **Right: the open item.** Where it sits (a breadcrumb), its kind, code and version, and **Add inside**, **Edit** and **Delete**. Three panes show what it holds:
  - **Skills**: the skills of the item and everything under it. **Add skill** works on any item: the first one quietly makes the item a skill holder and gives it a plain "Skills" group, so there is nothing to set up. **Add group** is optional, for sorting skills into named sets. A skill can be taken out of its group (the skill itself is kept). **Import and more** opens the syllabus editor (CSV import, requirements, mapping, comparison, course generation).
  - **Courses**: the courses placed on the item. A published course placed on a subject, syllabus or unit appears in the student library (`/dashboard/?hub_section=library`). Search for a course and **Add** it, or **Remove** it (the course is kept).
  - **Question banks and quizzes**: the banks, quizzes and exams linked to the item, added and removed the same way.

The open item and pane are in the address (`&item=ID&pane=skills|courses|content`), so a link opens the same place.

The workspace needs `manage_options`, because its endpoints are the curriculum administrator's. It uses the existing routes: `GET /curriculum/tree`, `POST|PUT|DELETE /curriculum/items`, `GET /curriculum/items/{id}` (the links), `POST|DELETE /curriculum/items/{id}/links`, `GET /curriculum/link-targets`, and `GET|POST /authoring/syllabuses/{id}[/commands]` for groups and skills.

## Permissions

The workspace needs `manage_options`. The other screens are the `tools` tab (`edit_posts`); those that need the curriculum administrator are hidden from other users. Skill map is also open to school staff, read only.

## Moved from the Content Hub

The Content Hub's Skills and Curriculum tabs moved here. Their old addresses redirect, keeping every other parameter (`AdminNavigation::moved_query()`):

| Old | New |
| --- | --- |
| `page=ohmylms-content&tab=skills[&section=…]` | `page=ohmylms-curriculum&tab=tools[&section=…]` |
| `page=ohmylms-content&tab=curriculum` | `page=ohmylms-curriculum&tab=workspace` |
| `…&tab=curriculum&view=syllabus&id=N` | `…ohmylms-curriculum&tab=workspace&view=syllabus&id=N` |
| `…&tab=curriculum&section=skill-map\|subjects`, `…&view=compare` | `…ohmylms-curriculum&tab=tools&section=…` |

App routes keep their paths (`/content-hub/skills`, `/content-hub/curriculum/…`); only the page and tab they open changed. The legacy hash routes `#/categories`, `#/tags` and `#/extensions/curriculum` open the workspace.
