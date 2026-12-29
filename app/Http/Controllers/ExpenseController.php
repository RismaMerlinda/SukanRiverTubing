<?php

namespace App\Http\Controllers;

use App\Models\Expense;
use App\Services\ExpenseService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Response;

class ExpenseController extends Controller
{
    public function __construct(
        protected ExpenseService $expenseService
    ) {}

    public function categories(Request $request): JsonResponse
    {
        $includeInactive = $request->boolean('include_inactive', true);
        return response()->json([
            'success' => true,
            'data' => $this->expenseService->listCategories($includeInactive),
        ]);
    }

    public function storeCategory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:120',
            'code' => 'nullable|string|max:40',
            'description' => 'nullable|string|max:500',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer|min:0|max:999',
        ]);

        try {
            $cat = $this->expenseService->createCategory($validated);
            return response()->json([
                'success' => true,
                'message' => 'Kategori pengeluaran berhasil ditambahkan.',
                'data' => $cat,
            ], 201);
        } catch (InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function updateCategory(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'description' => 'nullable|string|max:500',
            'is_active' => 'nullable|boolean',
            'sort_order' => 'nullable|integer|min:0|max:999',
        ]);

        try {
            $cat = $this->expenseService->updateCategory($id, $validated);
            return response()->json([
                'success' => true,
                'message' => 'Kategori pengeluaran berhasil diperbarui.',
                'data' => $cat,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only([
            'search',
            'category_id',
            'status',
            'start_date',
            'end_date',
            'per_page',
            'page',
        ]);

        $res = $this->expenseService->listExpenses($filters);

        return response()->json([
            'success' => true,
            'data' => $res['data'],
            'meta' => $res['meta'],
            'summary' => $res['summary'],
        ]);
    }

    public function show(string $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->expenseService->getDetail($id),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'expense_date' => 'required|date_format:Y-m-d',
            'category_id' => 'required|uuid|exists:expense_categories,id',
            'title' => 'required|string|max:200',
            'description' => 'nullable|string',
            'quantity' => 'nullable|integer|min:1|max:100000',
            'unit_price' => 'nullable|integer|min:0|max:1000000000',
            'amount' => 'required|integer|min:1|max:10000000000',
            'payment_method' => 'nullable|string|max:40',
            'recipient_name' => 'nullable|string|max:150',
            'notes' => 'nullable|string',
            'status' => 'nullable|string|in:PAID,PENDING',
            'guide_id' => 'nullable|uuid|exists:guides,id',
            'payroll_period_id' => 'nullable|uuid|exists:guide_payroll_periods,id',
            'proof' => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf|max:5120',
        ]);

        $admin = $request->attributes->get('admin');

        try {
            $expense = $this->expenseService->createExpense($validated, $request->file('proof'), $admin);
            return response()->json([
                'success' => true,
                'message' => 'Transaksi pengeluaran berhasil disimpan.',
                'data' => $expense,
            ], 201);
        } catch (InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'expense_date' => 'sometimes|required|date_format:Y-m-d',
            'category_id' => 'sometimes|required|uuid|exists:expense_categories,id',
            'title' => 'sometimes|required|string|max:200',
            'description' => 'nullable|string',
            'quantity' => 'nullable|integer|min:1|max:100000',
            'unit_price' => 'nullable|integer|min:0|max:1000000000',
            'amount' => 'sometimes|required|integer|min:1|max:10000000000',
            'payment_method' => 'nullable|string|max:40',
            'recipient_name' => 'nullable|string|max:150',
            'notes' => 'nullable|string',
            'status' => 'nullable|string|in:PAID,PENDING',
            'change_note' => 'nullable|string|max:500',
            'proof' => 'nullable|file|mimes:jpg,jpeg,png,webp,pdf|max:5120',
        ]);

        $admin = $request->attributes->get('admin');

        try {
            $expense = $this->expenseService->updateExpense($id, $validated, $request->file('proof'), $admin);
            return response()->json([
                'success' => true,
                'message' => 'Transaksi pengeluaran berhasil diperbarui.',
                'data' => $expense,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function cancel(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
        ]);
        $admin = $request->attributes->get('admin');

        try {
            $expense = $this->expenseService->cancelExpense($id, $validated['reason'], $admin);
            return response()->json([
                'success' => true,
                'message' => 'Transaksi pengeluaran dibatalkan.',
                'data' => $expense,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function viewProof(string $id): Response
    {
        $expense = Expense::findOrFail($id);
        if (!$expense->proof_path || !Storage::disk('local')->exists($expense->proof_path)) {
            return response()->json([
                'success' => false,
                'message' => 'Berkas nota/bukti tidak ditemukan.',
            ], 404);
        }

        return Storage::disk('local')->response($expense->proof_path);
    }
}
