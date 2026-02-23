@echo off
set DATABASE_URL=postgresql://postgres:loveyun@localhost:5432/chat_test?schema=public
npx prisma migrate deploy
npx prisma generate