// src/proxy.js
import { NextResponse } from 'next/server';

/**
 * Redirects the bare domain to www and the site's ads.txt file to the hosted
 * Monu delivery location, letting all other requests continue through the
 * default Next proxy flow.
 *
 * @param {import('next/server').NextRequest} request - Incoming request object.
 * @returns {import('next/server').NextResponse} Redirect response or continuation token.
 */
export function proxy(request) {
  // Read the Host header: nextUrl.hostname is the server's own bind address when running standalone.
  const hostname = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(':')[0].toLowerCase();
  if (hostname === 'gameplayplanner.com') {
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, 'https://www.gameplayplanner.com');
    return NextResponse.redirect(url, 301);
  }

  if (request.nextUrl.pathname === '/ads.txt') {
    return NextResponse.redirect('https://monu.delivery/adstxt/a/5/892ed4-6227-41b8-95d2-9c7cb4ffe471.txt', 301);
  }

  // Continue with the request if no redirection is needed
  return NextResponse.next();
}
