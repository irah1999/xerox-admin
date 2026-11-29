<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class SecurityHeaders implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        $response->setHeader('X-Content-Type-Options', 'nosniff')
            ->setHeader('X-Frame-Options', 'DENY')
            ->setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
            ->setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        // OG pages are HTML; everything else is JSON/API only
        if (! str_contains($response->getHeaderLine('Content-Type'), 'text/html')) {
            $response->setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
        }
        if (filter_var(env('app.cookieSecure', false), FILTER_VALIDATE_BOOLEAN)) {
            $response->setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }
    }
}
