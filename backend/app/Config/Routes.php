<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */
$routes->get('/', static fn () => service('response')->setJSON(['success' => true, 'message' => 'Xerox Admin API']));

$routes->group('v1', ['namespace' => 'App\Controllers\Api'], static function ($routes) {
    // ---------- Admin auth ----------
    $routes->post('auth/login', 'Admin\Auth::login');
    $routes->post('auth/refresh', 'Admin\Auth::refresh', ['filter' => 'csrftoken']);
    $routes->post('auth/logout', 'Admin\Auth::logout', ['filter' => 'csrftoken']);
    $routes->get('auth/me', 'Admin\Auth::me', ['filter' => 'auth']);

    // ---------- Admin (auth + csrf) ----------
    $routes->group('', ['filter' => ['auth', 'csrftoken']], static function ($routes) {
        $routes->get('tickets', 'Admin\Tickets::index');
        $routes->post('tickets', 'Admin\Tickets::create');
        $routes->get('tickets/(:num)', 'Admin\Tickets::show/$1');
        $routes->put('tickets/(:num)', 'Admin\Tickets::update/$1');
        $routes->delete('tickets/(:num)', 'Admin\Tickets::delete/$1');
        $routes->get('tickets/(:num)/payments', 'Admin\Payments::index/$1');
        $routes->post('tickets/(:num)/payments', 'Admin\Payments::create/$1');
        $routes->delete('tickets/(:num)/payments/(:num)', 'Admin\Payments::delete/$1/$2');

        $routes->get('announcements', 'Admin\Announcements::index');
        $routes->post('announcements', 'Admin\Announcements::create');
        $routes->get('announcements/(:num)', 'Admin\Announcements::show/$1');
        $routes->post('announcements/(:num)', 'Admin\Announcements::update/$1'); // multipart edit (_method=PUT style)
        $routes->delete('announcements/(:num)', 'Admin\Announcements::delete/$1');

        $routes->get('reports/tickets', 'Admin\Reports::tickets');
        $routes->get('reports/tickets/export', 'Admin\Reports::export');

        $routes->get('settings', 'Admin\Settings::show');
        $routes->put('settings/credentials', 'Admin\Settings::credentials');
        $routes->put('settings/whatsapp', 'Admin\Settings::whatsapp');
    });

    // ---------- Public (rate limited, cached) ----------
    $routes->group('public', ['filter' => 'ratelimit:60'], static function ($routes) {
        $routes->get('announcements/featured', 'Public\PublicApi::featured');
        $routes->get('announcements', 'Public\PublicApi::index');
        $routes->get('announcements/(:segment)', 'Public\PublicApi::show/$1');
        $routes->get('config', 'Public\PublicApi::config');
    });
});

// Open Graph page for social crawlers (see web/.htaccess)
$routes->get('og/(:segment)', 'Api\Public\PublicApi::og/$1', ['filter' => 'ratelimit:60']);
