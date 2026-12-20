import React from 'react'
import { hydrateRoot } from 'react-dom/client'
import { GuestPage } from './page'
hydrateRoot(
  document.getElementById('app'),
  <GuestPage
    page={JSON.parse(document.getElementById('page-data').textContent)}
  />
)
