import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import CheckboxGroup, { type CheckboxGroupProps } from './CheckboxGroup'

const options = [
  { label: 'Option 1', value: 'Option 1' },
  { label: 'Option 2', value: 'Option 2' }
]

// Checkboxes are role="checkbox" elements with aria-checked, so read them by accessible name.
const checked = () =>
  screen
    .getAllByRole('checkbox')
    .filter((c) => c.getAttribute('aria-checked') === 'true')
    .map((c) => c.textContent || c.closest('label')?.textContent)

describe('CheckboxGroup', () => {
  it('renders checked state straight from the value prop', () => {
    const { rerender } = render(
      <CheckboxGroup
        id='q'
        options={options}
        onChange={() => {}}
        shouldAddOtherOptionWithClarification
        value={{ selectedValues: ['Option 2'], isOtherChecked: false }}
      />
    )
    expect(checked()).toEqual(['Option 2'])

    rerender(
      <CheckboxGroup
        id='q'
        options={options}
        onChange={() => {}}
        shouldAddOtherOptionWithClarification
        value={{ selectedValues: ['Option 1'], isOtherChecked: true, otherValue: 'Else' }}
      />
    )
    expect(checked()).toEqual(['Option 1', 'Other'])
    expect(screen.getByDisplayValue('Else')).toBeInTheDocument()
  })

  it('reports the next value through onChange without keeping local state', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<CheckboxGroupProps['onChange']>()
    render(
      <CheckboxGroup
        id='q'
        options={options}
        onChange={onChange}
        shouldAddOtherOptionWithClarification
        value={{ selectedValues: ['Option 1'], isOtherChecked: false }}
      />
    )

    await user.click(screen.getByRole('checkbox', { name: 'Option 2' }))
    expect(onChange).toHaveBeenLastCalledWith({
      selectedValues: ['Option 1', 'Option 2'],
      isOtherChecked: false
    })

    await user.click(screen.getByRole('checkbox', { name: 'Option 1' }))
    // still controlled by the unchanged prop, so Option 1 is removed from the prop value
    expect(onChange).toHaveBeenLastCalledWith({ selectedValues: [], isOtherChecked: false })

    // nothing changed visually because the parent never updated `value`
    expect(checked()).toEqual(['Option 1'])
  })

  it('passes a checkbox-like event when shouldReturnEvent is set', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<CheckboxGroupProps['onChange']>()
    render(
      <CheckboxGroup
        id='q'
        options={options}
        onChange={onChange}
        shouldReturnEvent
        value={{ selectedValues: [], isOtherChecked: false }}
      />
    )

    await user.click(screen.getByRole('checkbox', { name: 'Option 2' }))
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ event: { target: { value: 'Option 2', checked: true } } })
    )
  })

  it('labels the group and shows the other input only when Other is checked', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn<CheckboxGroupProps['onChange']>()
    render(
      <>
        <span id='q-label'>Protection status</span>
        <CheckboxGroup
          id='q'
          aria-labelledby='q-label'
          options={options}
          onChange={onChange}
          shouldAddOtherOptionWithClarification
          value={{ selectedValues: [], isOtherChecked: false }}
        />
      </>
    )

    expect(screen.getByRole('group', { name: 'Protection status' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Other' }))
    expect(onChange).toHaveBeenLastCalledWith({
      selectedValues: [],
      isOtherChecked: true,
      otherValue: ''
    })
  })

  describe('exclusiveOptions', () => {
    const withNone = [...options, { label: 'None', value: 'None' }]
    const renderGroup = (value: CheckboxGroupProps['value']) => {
      const onChange = vi.fn<CheckboxGroupProps['onChange']>()
      render(
        <CheckboxGroup
          id='q'
          options={withNone}
          onChange={onChange}
          shouldAddOtherOptionWithClarification
          exclusiveOptions={['None']}
          value={value}
        />
      )
      return onChange
    }

    it('picking None clears every other answer, Other included', async () => {
      const user = userEvent.setup()
      const onChange = renderGroup({
        selectedValues: ['Option 1', 'Option 2'],
        isOtherChecked: true,
        otherValue: 'Else'
      })

      await user.click(screen.getByRole('checkbox', { name: 'None' }))
      expect(onChange).toHaveBeenLastCalledWith({ selectedValues: ['None'], isOtherChecked: false })
    })

    it('picking another option clears None', async () => {
      const user = userEvent.setup()
      const onChange = renderGroup({ selectedValues: ['None'], isOtherChecked: false })

      await user.click(screen.getByRole('checkbox', { name: 'Option 2' }))
      expect(onChange).toHaveBeenLastCalledWith({
        selectedValues: ['Option 2'],
        isOtherChecked: false
      })
    })

    it('checking Other clears None', async () => {
      const user = userEvent.setup()
      const onChange = renderGroup({ selectedValues: ['None'], isOtherChecked: false })

      await user.click(screen.getByRole('checkbox', { name: 'Other' }))
      expect(onChange).toHaveBeenLastCalledWith({
        selectedValues: [],
        isOtherChecked: true,
        otherValue: ''
      })
    })

    it('unticking an option leaves the rest alone', async () => {
      const user = userEvent.setup()
      const onChange = renderGroup({
        selectedValues: ['Option 1', 'Option 2'],
        isOtherChecked: false
      })

      await user.click(screen.getByRole('checkbox', { name: 'Option 1' }))
      expect(onChange).toHaveBeenLastCalledWith({
        selectedValues: ['Option 2'],
        isOtherChecked: false
      })
    })
  })
})
