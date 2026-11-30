/**
 * The website admin (/admin): edits the public website's content and works
 * its vacancies, job applications and contact messages. A page of its own,
 * signed in through the application's session (see context/AuthContext), and
 * dressed in the application's template (template.css, which also brings in
 * Bootstrap, the site stylesheet and admin.css underneath it).
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './template.css';
import AdminRoutes from './AdminRoutes.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AdminRoutes />
    </BrowserRouter>
  </React.StrictMode>,
);
