/**
 * Supabase-Projekt mit der zentralen Profiltabelle: Adresse und öffentlicher Schlüssel (publishable key).
 * Die Werte stehen in `.env.production`. Fehlt einer, liegen die Profile nur im jeweiligen Browser.
 * Der geheime Schlüssel (secret key) des Projekts gehört niemals hierher.
 */
export const SERVER_URL: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SERVER_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? ''
