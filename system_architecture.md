# System Architecture: Nexgen PC Builder

## 1. Overview
Nexgen PC Builder is a robust full-stack e-commerce and custom PC building platform. The system is decoupled into a frontend React client and a backend Node.js API, allowing for independent scaling and development.

## 2. Infrastructure & Hosting

- **Frontend Hosting (Vercel):** The React (Vite) client is deployed on Vercel. This leverages Vercel's global CDN and Edge Network to deliver static assets and the single-page application (SPA) rapidly to users worldwide. It also benefits from automated CI/CD directly from the version control repository.
- **Backend Hosting (AWS EC2):** The Express.js backend is hosted on an Amazon Web Services (AWS) EC2 instance. This provides complete control over the operating system, allowing for custom server configurations, background worker processes, and direct access to deployment environments using tools like Docker (as indicated by the `docker-compose` configurations).
- **Database (MongoDB):** A NoSQL document database used to store users, products, orders, configurations, categories, and more.
- **Caching & Queues (Redis):** Serves as an in-memory data structure store, heavily utilized by BullMQ for background job queues (e.g., email dispatch, AI processing) and optionally for caching responses or rate-limiting.

## 3. Architecture Diagram

```mermaid
graph TD
    Client[Client Browser / User] -->|HTTPS Requests| Vercel[Frontend: Vercel - React/Vite]
    Client -->|API Requests| EC2[Backend: AWS EC2 - Node.js/Express]
    
    subgraph AWS EC2 Instance [AWS EC2 Instance]
        API[Express REST API]
        Auth[Passport.js / JWT Auth]
        Security[Helmet, Rate Limiter, XSS Sanitize]
        
        API --> Auth
        API --> Security
        
        subgraph Background Workers [Background Workers - BullMQ]
            WorkerEmail[Email Worker]
            WorkerAI[AI Processing Worker]
        end
        
        API -.->|Enqueue Jobs| RedisCache[(Redis)]
        RedisCache -.->|Dequeue Jobs| WorkerEmail
        RedisCache -.->|Dequeue Jobs| WorkerAI
    end
    
    API <--> MongoDB[(MongoDB)]
    WorkerEmail <--> MongoDB
    WorkerAI <--> MongoDB
    
    API <--> Cloudinary[Cloudinary - Image Storage]
    API <--> PayPal[PayPal API - Payments]
    API <--> Gemini[Google Generative AI - Recs]
    WorkerAI <--> Gemini
    API <--> OAuth[Google OAuth 2.0]
    WorkerEmail <--> Nodemailer[SMTP / Nodemailer]
```

## 4. Key Components

### 4.1. Client Application (Frontend)
- Uses **React** with **Vite** for fast module bundling.
- **Redux Toolkit** and **React Query** are employed for robust state management and API data fetching with caching mechanisms.
- The UI is styled with **Tailwind CSS** and animated using **GSAP**.
- Forms and validation are handled by **React Hook Form**.

### 4.2. API Gateway & Controllers (Backend)
- An **Express.js** application that acts as the core API gateway.
- Endpoints are secured with middlewares like `helmet` (HTTP headers), `express-rate-limit` (DDoS protection), and `express-mongo-sanitize` / `express-xss-sanitizer` (injection prevention).
- Structured in a standard MVC/layered architecture: routes map to controllers, which in turn use services to interact with Mongoose models.

### 4.3. Background Processing
The architecture relies on asynchronous processing for heavy tasks to avoid blocking the main Event Loop:
- **Email Worker:** Listens to queues in Redis and handles dispatching order confirmations, password resets, and promotional emails via Nodemailer.
- **AI Worker:** Interfaces with the Google Generative AI API to compute and generate compatibility recommendations and custom build suggestions based on complex datasets.

### 4.4. Third-Party Integrations
- **Cloudinary:** Used for uploading, storing, and serving optimized images for products and user avatars.
- **PayPal SDK:** Integrated on both client and server to create orders, capture payments, and securely process transactions.
- **Google GenAI / Gemini:** Provides intelligent recommendations to the user dynamically.
- **Google OAuth:** Managed via Passport.js for seamless single sign-on (SSO).
