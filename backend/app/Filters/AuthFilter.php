<?php

namespace App\Filters;

use App\Libraries\AuthContext;
use App\Libraries\Jwt;
use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class AuthFilter implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $token = (string) $request->getCookie('access_token');
        $id    = $token !== '' ? Jwt::verify($token) : null;
        $admin = $id ? db_connect()->table('admins')->select('id, username, name, last_login_at')
            ->where('id', $id)->where('is_active', 1)->get()->getRowArray() : null;

        if (! $admin) {
            return service('response')->setStatusCode(401)->setJSON([
                'success' => false, 'message' => 'Unauthenticated.', 'errors' => new \stdClass(),
            ]);
        }
        AuthContext::$admin = $admin;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        // Admin responses must never be cached
        $response->setHeader('Cache-Control', 'no-store');
    }
}
