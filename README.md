# SecureCloud TaskFlow

A task manager built to practise full-stack development, containers and application security.

## Features

- Register and log in (bcrypt password hashing, JWT with 1-hour expiry)
- Create, edit, delete and filter tasks
- Each user can access only their own tasks

## Stack

React + Vite, Node.js + Express, PostgreSQL 17, Docker Compose

## Run locally

1. Create a `.env` file in the project root with the database password used by `docker-compose.yml` and a random `JWT_SECRET` (at least 32 characters). Never commit this file.
2. Start the API and database:

       docker compose up -d --build

3. Start the frontend:

       cd frontend
       npm install
       npm run dev

4. Open http://localhost:5173

## Security measures

- Parameterised SQL queries
- Server-side input validation and a 10 KB request limit
- API published only on `127.0.0.1`; database port not published
- CORS limited to the local frontend
- Secrets kept in `.env`, which is git-ignored

## Access-control test

With the containers running (Windows PowerShell):

    powershell -ExecutionPolicy Bypass -File .\test-access.ps1

| Check | Result |
|---|---|
| User B cannot see user A's task | Pass |
| User B cannot edit it | Pass (404) |
| User B cannot delete it | Pass (404) |
| User A's task is unchanged | Pass |

## Backup and restore

    docker compose exec db pg_dump -U taskflow_user -d taskflow -F c -f /tmp/taskflow.dump
    docker compose cp db:/tmp/taskflow.dump ./backups/taskflow.dump
    docker compose exec db createdb -U taskflow_user restore_test
    docker compose exec db pg_restore -U taskflow_user -d restore_test /tmp/taskflow.dump

Restore test: the task count in the restored database matched the original. Backups are git-ignored because they contain user data.

## Known limitations

- No rate limiting on login
- Token stored in `sessionStorage`
- Local HTTP only; HTTPS is needed before deployment
- Backups are manual and stored locally

## Planned

- Encrypted backups in a private S3 bucket
- Least-privilege IAM role, created with Terraform
- Review of AWS activity in CloudTrail