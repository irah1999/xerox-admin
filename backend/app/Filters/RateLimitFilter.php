<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

/** Usage: 'ratelimit:60' = 60 requests / minute / IP (public API). */
class RateLimitFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $limit = (int) ($arguments[0] ?? 60);
        if (service('throttler')->check('pub_' . md5($request->getIPAddress()), $limit, MINUTE) === false) {
            return service('response')->setStatusCode(429)
                ->setHeader('Retry-After', (string) service('throttler')->getTokenTime())
                ->setJSON(['success' => false, 'message' => 'Too many requests.', 'errors' => new \stdClass()]);
        }
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
    }
}
