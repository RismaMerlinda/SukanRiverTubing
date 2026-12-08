<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'midtrans' => [
        'is_production' => filter_var(env('MIDTRANS_IS_PRODUCTION', false), FILTER_VALIDATE_BOOLEAN),
        'merchant_id' => env('MIDTRANS_MERCHANT_ID'),
        'client_key' => env('MIDTRANS_CLIENT_KEY'),
        'server_key' => env('MIDTRANS_SERVER_KEY'),
        'signature_key' => env('MIDTRANS_SIGNATURE_KEY'),
        'notification_url' => env('MIDTRANS_NOTIFICATION_URL'),
        'finish_url' => env('MIDTRANS_FINISH_URL'),
        'unfinish_url' => env('MIDTRANS_UNFINISH_URL'),
        'error_url' => env('MIDTRANS_ERROR_URL'),
        'hold_minutes' => (int) env('MIDTRANS_HOLD_MINUTES', 15),
        'connect_timeout' => (int) env('MIDTRANS_CONNECT_TIMEOUT', 15),
        'timeout' => (int) env('MIDTRANS_TIMEOUT', 30),
    ],

    'whatsapp' => [
        'mode' => env('WHATSAPP_MODE', 'mock'),
        'access_token' => env('WHATSAPP_ACCESS_TOKEN'),
        'phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID'),
        'business_account_id' => env('WHATSAPP_BUSINESS_ACCOUNT_ID'),
        'template_name' => env('WHATSAPP_TEMPLATE_NAME', 'sukan_reservasi_lunas'),
        'cod_template_name' => env('WHATSAPP_COD_TEMPLATE_NAME', 'sukan_reservasi_cod'),
        'api_version' => env('WHATSAPP_API_VERSION', 'v21.0'),
    ],

];
