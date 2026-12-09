"""Write desensitized cell matrices to .xls/.xlsx for P1 extract replay.

Usage:
  write_statement.py --spec spec.json

The spec is a JSON array of {"path": "...", "kind": "xls|xlsx", "cells": [[...]]}.
Only values are written: no styles, images or original workbooks are copied.
"""
import argparse
import json


def write_workbook(path, kind, cells):
    if kind == 'xlsx':
        import openpyxl
        book = openpyxl.Workbook()
        sheet = book.active
        for r, row in enumerate(cells):
            for c, value in enumerate(row):
                if value is not None:
                    sheet.cell(row=r + 1, column=c + 1, value=value)
        book.save(path)
        return
    if kind == 'xls':
        import xlwt
        book = xlwt.Workbook()
        sheet = book.add_sheet('sheet1')
        for r, row in enumerate(cells):
            for c, value in enumerate(row):
                if value is not None:
                    sheet.write(r, c, value)
        book.save(path)
        return
    raise ValueError(f'unsupported kind: {kind}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--spec', required=True)
    args = parser.parse_args()
    with open(args.spec, encoding='utf-8') as stream:
        spec = json.load(stream)
    for item in spec:
        write_workbook(item['path'], item['kind'], item['cells'])
    print(json.dumps({'ok': True, 'written': len(spec)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
