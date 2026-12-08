import unittest
from unittest.mock import patch

import smoke_stock


class StockSmokeTest(unittest.TestCase):
    def run_cycle(self, after_reserve: int, after_release: int) -> int:
        responses = [
            (200, {"sizes": {"M": 4}}),
            (200, {}),
            (200, {"sizes": {"M": after_reserve}}),
            (200, {}),
            (200, {"sizes": {"M": after_release}}),
        ]
        with patch.object(smoke_stock, "request_json", side_effect=responses):
            return smoke_stock.main()

    def test_correct_stock_changes_succeed(self):
        self.assertEqual(self.run_cycle(3, 4), 0)

    def test_unchanged_stock_fails(self):
        self.assertEqual(self.run_cycle(4, 4), 1)

    def test_unrestored_stock_fails(self):
        self.assertEqual(self.run_cycle(3, 3), 1)


if __name__ == "__main__":
    unittest.main()
