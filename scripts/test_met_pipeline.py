"""Run with python -m unittest discover -s scripts. No model downloads required."""

import unittest

import numpy as np
from index_met import descriptor, sculpture, size_cm
from met_detect import candidates, restore


class TestMetPipeline(unittest.TestCase):
    def test_rotations_restore_image_space(self):
        points = np.array([[18, 29], [0, 0], [6, 12]])
        x, y = points.T
        for turn, rotated in [(1, (y, 18 - x)), (-1, (29 - y, x))]:
            np.testing.assert_equal(
                restore(np.column_stack(rotated), turn, 19, 30), points
            )

    def test_wide_crops_and_reclining_get_extra_views(self):
        frame = np.zeros((150, 250, 3), np.uint8)

        def pose(frame, boxes):
            return np.zeros((1, 17, 2)), np.ones((1, 17))

        def turns(group, w):
            return [
                c["turn"]
                for c in candidates(frame, lambda _: [[0, 0, w, 130]], pose, group)
            ]

        self.assertEqual(turns("kneeling", 75), [0])
        self.assertEqual(turns("reclining", 75), [0, 1, -1])
        self.assertEqual(turns("study", 220), [0, 1, -1])

    def test_mirror_disagreement_and_missing_ankle(self):
        data = dict(
            points=[[0.5, 0.1]] * 5
            + [
                [0.4, y] if i == 0 else [0.6, y]
                for y in [0.2, 0.35, 0.5, 0.51, 0.65, 0.85]
                for i in range(2)
            ],
            box=True,
            score=[0.7] * 17,
            error=[0] * 17,
        )
        self.assertIsNotNone(descriptor(data, 1, True))
        data["error"][-1] = 0.3
        self.assertIsNone(descriptor(data, 1, True))
        self.assertIsNotNone(descriptor(data, 1, False))
        data["error"][5] = 0.4
        self.assertIsNone(descriptor(data, 1, False))

    def test_museum_dimensions(self):
        self.assertAlmostEqual(
            size_cm({"dimensions": "H. 3 in. (7.62 × 81.4 cm)"}), 81.4
        )
        self.assertIsNone(size_cm({"dimensions": ""}))
        record = dict(classification="Drawings", objectName="Figure", medium="Graphite")
        self.assertFalse(sculpture(record))
        self.assertTrue(sculpture({**record, "classification": "Bronzes"}))
