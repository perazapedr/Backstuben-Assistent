export const LIVE_ORDER_TOOLS = [
  {
    type: 'function',
    name: 'get_current_order',
    description:
      'Liest den exakten aktuellen Auftragsstand rechts in der Oberfläche (alle Produktpositionen mit Mengen, Termin, Übergabeart und fehlenden Angaben). Immer aufrufen, bevor du bestätigst, was aktuell erfasst ist.',
    parameters: {
      type: 'object',
      properties: {}
    }
  },
  {
    type: 'function',
    name: 'set_order_item',
    description:
      'Fügt ein Produkt mit konkreter Stückzahl zum Auftrag hinzu oder setzt die Gesamtmenge einer bestehenden Position neu (ersetzt, addiert nicht).',
    parameters: {
      type: 'object',
      properties: {
        productId: {
          type: 'string',
          description:
            'Katalog-ID: normales_broetchen, kaesebroetchen, salamibroetchen, putenwurstbroetchen, belegtes_broetchen, buttercroissant, schokocroissant, laugengebaeck, brot, salat_extra, nudelsalat_portion'
        },
        targetName: {
          type: 'string',
          description: 'Produktname auf Deutsch'
        },
        quantity: {
          type: 'number',
          description: 'Bestätigte Stückzahl (> 0)'
        },
        variant: {
          type: 'string',
          description: 'Optionaler Belag oder Variante'
        },
        notes: {
          type: 'string',
          description: 'Optionaler Hinweis zur Position'
        }
      },
      required: ['targetName', 'quantity']
    }
  },
  {
    type: 'function',
    name: 'remove_order_item',
    description: 'Entfernt eine Produktposition vollständig aus dem Auftrag.',
    parameters: {
      type: 'object',
      properties: {
        productId: { type: 'string' },
        targetName: { type: 'string' }
      },
      required: ['targetName']
    }
  },
  {
    type: 'function',
    name: 'update_order_info',
    description:
      'Aktualisiert Kundenname, Datum, Uhrzeit, Übergabeart (pickup/delivery), Lieferkosten oder einen Sonderwunsch (z. B. Salat auf die Brötchen legen).',
    parameters: {
      type: 'object',
      properties: {
        customerName: { type: 'string' },
        dueDate: { type: 'string' },
        dueTime: { type: 'string', description: 'Uhrzeit im Format HH:MM, z. B. 09:00' },
        fulfillment: { type: 'string', description: 'pickup oder delivery' },
        deliveryCostEur: { type: 'number' },
        addRequirement: { type: 'string' }
      }
    }
  }
];
