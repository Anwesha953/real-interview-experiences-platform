# InterviewVault

**Live:** https://interviewvault-sigma.vercel.app

A community platform where students and job seekers anonymously share real interview experiences: the question they were asked, the answer they gave, and how the interviewer reacted. Others can search and filter these by company, role and topic to prepare for what actually happens in an interview.

## Features
- Anonymous posting, no login needed
- Live feed with search, company/role filters, topic chips and sorting
- Live stats (experiences, companies, roles) from the database
- Topic and level tags on every post
- Dark mode (remembers your choice), mobile-friendly layout
- Input validation, length limits, basic spam protection (honeypot + per-IP rate limit)
- All user content is HTML-escaped (XSS-safe)

## Tech stack
- **Frontend:** HTML, CSS, vanilla JavaScript (deployed on Vercel)
- **Backend:** Python Flask REST API + SQLite (deployed on PythonAnywhere)

## API
| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/posts` | Latest 500 posts (newest first) |
| POST | `/add` | Add a post (`company`, `role`, `question1` required; `answer`, `reaction`, `topic`, `level` optional) |
| GET | `/count` | Number of posts |
| GET | `/stats` | Posts, distinct companies and roles |
| GET | `/health` | Health check |

## Run locally
```bash
cd backend
pip install -r requirements.txt
python app.py
```
Then open http://localhost:5000 — the frontend is served by Flask and talks to the local API.

The database lives outside the repo (`~/interviewvault_data/interview_platform.db`, or set `INTERVIEWVAULT_DB`) so deployments never overwrite real posts. On first run it is created from `backend/interview_platform.db`.

## Roadmap
- Optional accounts, upvotes and bookmarks
- Moderation tools and reporting
- More question fields per experience (multiple rounds)
