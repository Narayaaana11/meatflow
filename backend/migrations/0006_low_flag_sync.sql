-- Sync catalog_items.low flag with cut_inventory.reorder threshold (default 5 kg / 3 trays)
UPDATE catalog_items
SET low = CASE
  WHEN stock_kg <= COALESCE(
    (SELECT ci.reorder FROM cut_inventory ci WHERE ci.shop_id = catalog_items.shop_id AND LOWER(ci.product) = LOWER(catalog_items.name) LIMIT 1),
    CASE WHEN unit = 'tray' THEN 3 ELSE 5 END
  ) THEN 1
  ELSE 0
END;
