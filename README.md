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
