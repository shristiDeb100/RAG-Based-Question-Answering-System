# Document RAG Frontend

A modern Next.js frontend for the Document RAG system with Tailwind CSS styling.

## Features

- 📄 **PDF Upload**: Upload PDF documents to the vector store
- 🔍 **Document Search**: Search across uploaded documents
- 🤖 **AI Queries**: Get AI-powered answers using RAG
- 💬 **Chat Interface**: Clean chat UI for interaction
- 📱 **Responsive Design**: Works on desktop and mobile

## Setup

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

```bash
npm install
```

### Environment Variables

Create a `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build

```bash
npm run build
npm start
```

## API Integration

The frontend connects to the backend API with these endpoints:

- `POST /upload` - Upload PDF files
- `POST /query` - Send queries
- `GET /documents/count` - Get document count
- `GET /health` - Health check

## Features

### 1. Document Upload

- Click the upload area to select a PDF file
- Automatic processing and storage in vector database

### 2. Search & Query

- Type your question in the input field
- Get AI-powered responses based on document content
- Real-time chat interface

### 3. Document Count

- View the number of documents loaded
- Auto-refreshes every 5 seconds

## Technology Stack

- **Framework**: Next.js 14
- **Styling**: Tailwind CSS
- **HTTP Client**: Axios
- **Language**: TypeScript
