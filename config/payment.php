<?php

return [
    'qris' => [
        'image' => env('QRIS_IMAGE', 'qris-placeholder.png'),
        'image_dir' => '/images/payment',
        'merchant_name' => env('QRIS_MERCHANT_NAME', 'SUKAN RIVER TUBING'),
        'is_placeholder' => filter_var(env('QRIS_IS_PLACEHOLDER', true), FILTER_VALIDATE_BOOLEAN),
    ],
    'bca' => [
        'bank_name' => env('BCA_BANK_NAME', 'Bank Central Asia'),
        'account_number' => env('BCA_ACCOUNT_NUMBER', '1234567890'),
        'account_holder' => env('BCA_ACCOUNT_HOLDER', 'SUKAN RIVER TUBING'),
        'is_placeholder' => filter_var(env('BCA_IS_PLACEHOLDER', true), FILTER_VALIDATE_BOOLEAN),
    ],
    'hold_minutes' => (int) env('PAYMENT_HOLD_MINUTES', 60),
    'proof_max_kb' => 5120,
];
