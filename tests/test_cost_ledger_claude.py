"""Cost ledger: Claude chat calls are priced per served model and capped by their own budget."""
from types import SimpleNamespace as NS

import pytest

from cost_ledger import CLAUDE_MODELS, BudgetExceeded, CostLedger, claude_cost


def usage(input_tokens=1000, output_tokens=200, cache_read=0, cache_write=0, iterations=None):
    return NS(input_tokens=input_tokens, output_tokens=output_tokens, cache_read_input_tokens=cache_read,
              cache_creation_input_tokens=cache_write, iterations=iterations)


def it(model, input_tokens, output_tokens, kind='message'):
    return NS(type=kind, model=model, input_tokens=input_tokens, output_tokens=output_tokens,
              cache_read_input_tokens=0, cache_creation_input_tokens=0)


@pytest.fixture
def ledger(tmp_path):
    return CostLedger(path=str(tmp_path / 'c.db'), budget=10, opening=0)


def test_claude_cost_prices_input_output_and_cache():
    p = CLAUDE_MODELS['claude-opus-5-5']
    cost = claude_cost('claude-opus-5-5', usage(1000, 200, cache_read=500, cache_write=100))
    expected = 1000 * p['input'] + 200 * p['output'] + 500 * p['cache_read'] + 100 * p['cache_write']
    assert cost == pytest.approx(expected)


def test_claude_cost_uses_each_iteration_model_after_a_fallback():
    u = usage(iterations=[it('claude-opus-5-5', 1000, 50), it('claude-opus-4-8', 1200, 300, 'fallback_message')])
    a, b = CLAUDE_MODELS['claude-opus-5-5'], CLAUDE_MODELS['claude-opus-4-8']
    assert claude_cost('claude-opus-5-5', u) == pytest.approx(
        1000 * a['input'] + 50 * a['output'] + 1200 * b['input'] + 300 * b['output'])


def test_claude_cost_is_unknown_for_an_unpriced_model():
    assert claude_cost('claude-opus-5-5', usage(iterations=[it('some-new-model', 10, 10)])) is None
    assert claude_cost('some-new-model', usage()) is None


def test_reserve_accepts_claude_models(ledger):
    assert ledger.reserve('chat', 'claude-opus-5-5', 0.05)


def test_settle_claude_records_the_actual_cost(ledger):
    a = ledger.reserve('chat', 'claude-opus-5-5', 0.5)
    ledger.settle_claude(a, 'claude-opus-5-5', usage(1000, 200))
    assert ledger.summary()['estimated_usd'] == pytest.approx(claude_cost('claude-opus-5-5', usage(1000, 200)))


def test_settle_claude_keeps_the_reservation_when_the_price_is_unknown(ledger):
    a = ledger.reserve('chat', 'claude-opus-5-5', 0.5)
    ledger.settle_claude(a, 'claude-opus-5-5', usage(iterations=[it('some-new-model', 10, 10)]))
    assert ledger.summary()['estimated_usd'] == pytest.approx(0.5)


def test_sub_budget_caps_claude_spend_below_the_global_budget(ledger):
    ledger.reserve('chat', 'claude-opus-5-5', 0.9, sub_budget=('claude-', 1.0))
    with pytest.raises(BudgetExceeded):
        ledger.reserve('chat', 'claude-opus-5-5', 0.2, sub_budget=('claude-', 1.0))
    # Other spend is not counted against the chat cap.
    ledger.reserve('photos', 'places_photo', 0.007)
    assert ledger.month_spend('claude-') == pytest.approx(0.9)
