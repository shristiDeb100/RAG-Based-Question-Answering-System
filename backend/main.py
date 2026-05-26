from dotenv import load_dotenv
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_mistralai import ChatMistralAI
from langchain_core.prompts import ChatPromptTemplate


load_dotenv()


embedding_model=HuggingFaceEmbeddings()

vectorstore=Chroma(
    persist_directory="chroma_db",
    embedding_function=embedding_model
)

retriever =vectorstore.as_retriever(
    search_type="mmr",
    search_kwargs={
        "k":4,
        "fetch_k":10,
        "lambda_mult":0.5
    }
)


llm=ChatMistralAI(model="mistral-small-2506")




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
            """context:
            {context}
            Question:
            {question}"""
            
        )
    ]
)


print("RAG System created")
print("Press 0 to exit")

while True:
    query=input("You :")
    if query =="0":
        break
    
    docs=retriever.invoke(query)
    context = "\n\n".join([doc.page_content for doc in docs])    
    
    final_prompt=prompt.invoke({
        "context":context,
        "question":query
    }
        )
    
    response=llm.invoke(final_prompt)
    
    print("\n AI:", {response.content})