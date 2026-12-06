# Nexgen PC Builder

A comprehensive, full-stack e-commerce and custom PC building web application. The platform allows users to browse components, build custom PCs, get AI-powered recommendations, and securely purchase products.

## Features

- **E-Commerce Essentials:** Product catalog, categories, cart management, wishlist, and secure checkout.
- **Custom PC Builder:** Dynamically pick and match PC components to build the perfect setup.
- **AI-Powered Recommendations:** Integrated with Google Generative AI to assist users in selecting compatible and optimal components.
- **Authentication & Security:** Secure local authentication with JWT, plus Google OAuth integration via Passport.js. XSS protection and rate limiting implemented.
- **Payment Integration:** Seamless payment processing using PayPal.
- **User Dashboard:** Manage orders, digital wallets, coupons, notifications, and referrals.
- **Background Processing:** Reliable email delivery and AI job processing using Redis and BullMQ.
- **Admin Panel:** Complete administrative control over products, users, orders, and blacklisted entities.

## Tech Stack

### Frontend (Hosted on Vercel)
- **Framework:** React 19 (via Vite)
- **State Management:** Redux Toolkit, Tanstack Query (React Query)
- **Styling:** Tailwind CSS, Radix UI components
- **Animations:** GSAP (GreenSock)
- **Form Handling:** React Hook Form
- **Data Visualization & Exports:** Recharts, jsPDF, SheetJS (xlsx)
- **Payment UI:** PayPal React SDK

### Backend (Hosted on AWS EC2)
- **Runtime:** Node.js (Express.js)
- **Database:** MongoDB (Mongoose)
- **Caching & Queues:** Redis, BullMQ
- **Authentication:** Passport.js (Google OAuth), JWT, bcryptjs
- **File Storage:** Cloudinary (via Multer)
- **AI Integration:** Google Generative AI (`@google/genai`)
- **Security:** Helmet, express-rate-limit, express-mongo-sanitize, express-xss-sanitizer

## Local Development

### Prerequisites
- Node.js (v18+)
- MongoDB instance
- Redis server
- Cloudinary account
- Google OAuth credentials
- PayPal Developer credentials
- Gemini API key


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
    WorkerEmail <--> Brevo[Brevo Transactional Email API]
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
- **Email Worker:** Listens to queues in Redis and handles dispatching order confirmations, password resets, and promotional emails via Brevo's HTTP API.
- **AI Worker:** Interfaces with the Google Generative AI API to compute and generate compatibility recommendations and custom build suggestions based on complex datasets.

### 4.4. Third-Party Integrations
- **Cloudinary:** Used for uploading, storing, and serving optimized images for products and user avatars.
- **PayPal SDK:** Integrated on both client and server to create orders, capture payments, and securely process transactions.
- **Google GenAI / Gemini:** Provides intelligent recommendations to the user dynamically.
- **Google OAuth:** Managed via Passport.js for seamless single sign-on (SSO).


### Setup

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd nexgen-pc-builder
   ```

2. **Install Dependencies:**
   ```bash
   npm install           # Installs root dependencies (concurrently)
   cd backend && npm install
   cd ../client && npm install
   ```

3. **Environment Variables:**
   - Create a `.env` file in the `backend/` directory.
   - Create a `.env` file in the `client/` directory.
   *(Refer to the existing `.env.example` or required variables based on the tech stack).*

4. **Run the Application:**
   From the root directory, you can start both frontend and backend concurrently:
   ```bash
   npm run dev
   ```

### Docker (Optional)
To run the app using Docker:
- **Development:** `npm run docker:dev`
- **Production:** `npm run docker:prod`

## License
ISC
