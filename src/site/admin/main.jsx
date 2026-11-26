/**
 * The website admin (/admin): edits the public website's content and works
 * its vacancies, job applications and contact messages. A page of its own,
 * signed in through the application's session (see context/AuthContext).
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../App.css';
import './admin.css';
import AdminRoutes from './AdminRoutes.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AdminRoutes />
    </BrowserRouter>
  </React.StrictMode>,
);
