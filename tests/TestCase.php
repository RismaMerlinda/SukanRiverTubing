<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.midtrans.is_production' => false,
            'services.midtrans.server_key' => 'SB-Mid-server-TEST-KEY-123456',
            'services.midtrans.client_key' => 'SB-Mid-client-TEST-KEY-123456',
            'services.midtrans.hold_minutes' => 15,
            'services.whatsapp.mode' => 'mock',
        ]);

        Http::fake([
            'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
                'token' => 'snap-token-mock-12345',
                'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-mock-12345',
            ], 201),
        ]);
    }
}
