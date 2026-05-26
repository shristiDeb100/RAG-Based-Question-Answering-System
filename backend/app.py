from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_mistralai import ChatMistralAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_community.document_loaders import PyPDFLoader
import os
import tempfile

load_dotenv()

app = FastAPI()

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize embeddings and vector store
embedding_model = HuggingFaceEmbeddings()

vectorstore = Chroma(
    persist_directory="chroma_db",
    embedding_function=embedding_model
)

retriever = vectorstore.as_retriever(
    search_type="mmr",
    search_kwargs={
        "k": 4,
        "fetch_k": 10,
        "lambda_mult": 0.5
    }
)

# Initialize LLM
llm = ChatMistralAI(model="mistral-small-2506")

# Create prompt template
prompt = ChatPromptTemplate.from_messages(
    [
        (
            "system",
            """
You are a helpful AI assistant.

You must answer the user's question only from the given document context.

If the answer is present in the context, give a clear and simple answer.

If the answer is not present in the context, say:
"Sorry, the answer is not available in the given document."

Do not make up answers.
Do not use outside knowledge.

Context:
{context}
"""
        ),
        (
            "human",
            """Context:
{context}

Question:
{question}"""
        )
    ]
)

class QueryRequest(BaseModel):
    question: str

class QueryResponse(BaseModel):
    answer: str
    sources: list = []

@app.get("/health")
def health_check():
    """Health check endpoint"""
    return {"status": "ok"}

@app.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    """Upload and process a PDF document"""
    try:
        if not file.filename.endswith('.pdf'):
            raise HTTPException(status_code=400, detail="Only PDF files are supported")
        
        # Save uploaded file temporarily
        with tempfile.NamedTemporaryFile(delete=False, suffix='.pdf') as tmp_file:
            content = await file.read()
            tmp_file.write(content)
            tmp_path = tmp_file.name
        
        # Load PDF
        loader = PyPDFLoader(tmp_path)
        documents = loader.load()
        
        # Add to vector store
        vectorstore.add_documents(documents)
        
        # Clean up temp file
        os.unlink(tmp_path)
        
        return {
            "message": f"Document '{file.filename}' uploaded successfully",
            "pages": len(documents),
            "filename": file.filename
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/query", response_model=QueryResponse)
async def query_documents(request: QueryRequest):
    """Query the documents using RAG"""
    try:
        if not request.question.strip():
            raise HTTPException(status_code=400, detail="Question cannot be empty")
        
        # Retrieve relevant documents
        docs = retriever.invoke(request.question)
        context = "\n\n".join([doc.page_content for doc in docs])
        
        # Generate response
        final_prompt = prompt.invoke({
            "context": context,
            "question": request.question
        })
        
        response = llm.invoke(final_prompt)
        
        return QueryResponse(
            answer=response.content,
            sources=[{"content": doc.page_content[:100] + "..."} for doc in docs]
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/documents/count")
def get_document_count():
    """Get the count of documents in the vector store"""
    try:
        count = vectorstore._collection.count()
        return {"document_count": count}
    except Exception as e:
        return {"document_count": 0, "error": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
