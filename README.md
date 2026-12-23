# Quizloom Learning Compass

Help me build an AI-powered app using Lovable AI.

Build a modern, production-ready AI study and exam platform named "Evoluter" with dark mode. 

Key Requirements:

1. Multi-Exam Hub: Support toggling between School (GSEB/CBSE Std 1-12, Navodaya, Gujarat SSC), Entrance (GUJCET, JEE/NEET, CAT), and Civil Services (GPSC & UPSC Prelims).

2. Multilingual Engine: Fully support English, Gujarati, and Hindi.

3. Multi-Format Input: Allow students to upload PDFs, text notes, or audio/video lecture files.

4. AI Test Generator (Using Lovable AI / Gemini 3.8 Flash):

   - When a student uploads material, use the backend AI integration to parse the content.

   - For School/Navodaya/SSC: Generate strictly 1-mark questions (MCQs, fill-in-the-blanks).

   - For GPSC/UPSC: Generate analytical statement-based MCQs with negative marking logic.

   - Output must be structured JSON containing question, options, correct answer, and detailed step-by-step explanations.

5. Interactive UI: Render clean quiz cards, instant accuracy feedback, and weakness heatmaps.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://quizloom-learning-compass.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2aa39eeb-f842-411c-97dd-b1553a6a0311).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
