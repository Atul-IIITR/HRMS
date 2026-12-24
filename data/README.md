# Data directory

The application loads its starting data from this folder. Everything currently here is a
**clearly-labelled synthetic development fixture**, created because the real assessment files
were not present in the workspace. None of it claims to be official company data.

## Using the real assessment files

Drop the official files into these subfolders and re-run `npm run seed`. The loader prefers a
"real" file (any `.json`/`.csv` whose name does **not** contain `seed`) over the synthetic one.

| Folder | What goes here | Formats supported |
|---|---|---|
| `data/employees/` | Employee master data | `.json`, `.csv` |
| `data/holidays/` | Holiday list | `.json`, `.csv` |
| `data/policy/` | HR policy document (policy assistant) | `.pdf`, `.md`, `.txt` |
| `data/job-description/` | Job description (resume screening) | `.pdf`, `.md`, `.txt` |
| `data/resumes/` | One file per candidate | `.pdf`, `.md`, `.txt` |

### Employee file shape

**JSON:** `{ "employees": [ { employeeCode, firstName, lastName, email, role, department,
designation, joiningDate (YYYY-MM-DD), managerCode|null, password? } ] }`

**CSV:** a header row with those same column names (`managerCode` references another row's
`employeeCode`; leave blank for none).

- `role` must be one of `HR_ADMIN`, `MANAGER`, `EMPLOYEE`.
- If `password` is omitted, the documented dev password is used (local demo only).

### Holiday file shape

**JSON:** `{ "holidays": [ { "name": "Diwali", "date": "2026-11-08" } ] }`
**CSV:** header row `name,date`.

## Confidentiality

Real resumes and employee records may be confidential. They are **git-ignored under
`data/real/`** if you place them there, and should not be committed to a public repository
without authorization.
