import { describe, expect, it } from 'vitest'
import { draftOf, editOf, parseFigure, scaleDraft } from './entry-edit'

const shake = {
  description: 'Protein shake',
  energyKj: 1255,
  proteinG: 32,
  satFatG: 5,
  time: '14:20',
}

describe('draftOf', () => {
  it('shows energy in the person’s unit and leaves unknowns empty', () => {
    expect(draftOf(shake, 'kcal')).toEqual({
      description: 'Protein shake',
      energy: '300',
      protein: '32',
      satFat: '5',
      fibre: '',
      time: '14:20',
    })
    expect(draftOf(shake, 'kJ').energy).toBe('1255')
  })
})

describe('parseFigure', () => {
  it('reads plain and comma decimals', () => {
    expect(parseFigure(' 12 ')).toBe(12)
    expect(parseFigure('1,5')).toBe(1.5)
    expect(parseFigure('.5')).toBe(0.5)
  })

  it('tells empty from wrong', () => {
    expect(parseFigure('')).toBeNull()
    expect(parseFigure('12g')).toBeNaN()
    expect(parseFigure('-3')).toBeNaN()
  })
})

describe('scaleDraft', () => {
  it('scales every figure and keeps the words and the time', () => {
    const draft = draftOf(shake, 'kcal')
    expect(scaleDraft(draft, 1.5)).toEqual({
      ...draft,
      energy: '450',
      protein: '48',
      satFat: '7.5',
    })
  })

  it('leaves an empty or broken field alone', () => {
    const draft = { ...draftOf(shake, 'kJ'), protein: 'lots' }
    expect(scaleDraft(draft, 2)).toMatchObject({ protein: 'lots', fibre: '' })
  })
})

describe('editOf', () => {
  it('converts kcal back to kJ and drops empty optional figures', () => {
    expect(editOf(draftOf(shake, 'kcal'), 'kcal')).toEqual({
      edit: {
        description: 'Protein shake',
        energyKj: 1255,
        proteinG: 32,
        satFatG: 5,
        time: '14:20',
      },
    })
    const bare = { ...draftOf(shake, 'kJ'), satFat: '', time: ' ' }
    expect(editOf(bare, 'kJ')).toEqual({
      edit: { description: 'Protein shake', energyKj: 1255, proteinG: 32 },
    })
  })

  it('pads a one-digit hour', () => {
    const draft = { ...draftOf(shake, 'kJ'), time: '7:05' }
    expect(editOf(draft, 'kJ')).toMatchObject({ edit: { time: '07:05' } })
  })

  it('says what to fix', () => {
    const draft = draftOf(shake, 'kJ')
    expect(editOf({ ...draft, description: ' ' }, 'kJ')).toEqual({
      problem: 'Say what the food was.',
    })
    expect(editOf({ ...draft, energy: '' }, 'kcal')).toEqual({
      problem: 'Give the energy in kcal.',
    })
    expect(editOf({ ...draft, protein: 'x' }, 'kJ')).toHaveProperty('problem')
    expect(editOf({ ...draft, fibre: 'x' }, 'kJ')).toHaveProperty('problem')
    expect(editOf({ ...draft, time: '24:00' }, 'kJ')).toHaveProperty('problem')
  })
})
