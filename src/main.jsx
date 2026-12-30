import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import {AptabaseProvider} from "@aptabase/react";

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
      <AptabaseProvider appKey="A-EU-5588370139">
    <App />
      </AptabaseProvider>
  </React.StrictMode>
);
