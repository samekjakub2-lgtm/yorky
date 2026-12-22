const LOCAL_HOSTS = ['127.0.0.1', 'localhost'];

function read(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Chýba ${name}. Spusti testy cez: npm run test:e2e:app`);
  return value;
}

function readLocalUrl(name: string): string {
  const value = read(name);
  if (!LOCAL_HOSTS.includes(new URL(value).hostname)) {
    throw new Error(`${name} nie je lokálna adresa. E2E testy nesmú bežať proti produkcii.`);
  }
  return value;
}

/** Nastavenie testov; vyhodí chybu, ak by čokoľvek smerovalo mimo tohto počítača. */
export function requireLocalEnv() {
  return {
    supabaseUrl: readLocalUrl('NEXT_PUBLIC_SUPABASE_URL'),
    databaseUrl: readLocalUrl('E2E_DATABASE_URL'),
    mailUrl: readLocalUrl('E2E_MAIL_URL'),
    secretKey: read('SUPABASE_SECRET_KEY'),
    healthcheckToken: read('HEALTHCHECK_TOKEN'),
  };
}
