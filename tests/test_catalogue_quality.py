import unittest

from tools.catalogue_quality import validate_catalogue


class CatalogueQualityTests(unittest.TestCase):
    def test_accepts_approved_public_artwork(self):
        records = [{
            "id": "art-1",
            "title": "Untitled study",
            "artist_name": "A. Artist",
            "status": "APPROVED",
            "asking_price_minor": 125000,
            "image_url": "https://cdn.example.test/art-1.jpg",
        }]
        self.assertEqual(validate_catalogue(records), [])

    def test_rejects_unapproved_artwork(self):
        record = {"id": "art-2", "title": "Draft", "artist_name": "Artist", "status": "PENDING"}
        self.assertTrue(any("non-approved" in error for error in validate_catalogue([record])))

    def test_rejects_duplicate_ids(self):
        record = {"id": "same", "title": "Work", "artist_name": "Artist", "status": "APPROVED"}
        self.assertTrue(any("duplicate artwork id" in error for error in validate_catalogue([record, record])))

    def test_rejects_invalid_price_and_non_https_image(self):
        record = {
            "id": "art-3", "title": "Work", "artist_name": "Artist", "status": "APPROVED",
            "asking_price_minor": -1, "image_url": "http://example.test/image.jpg",
        }
        errors = validate_catalogue([record])
        self.assertTrue(any("asking_price_minor" in error for error in errors))
        self.assertTrue(any("image_url" in error for error in errors))

    def test_requires_array(self):
        self.assertTrue(validate_catalogue({"id": "not-an-array"}))


if __name__ == "__main__":
    unittest.main()
