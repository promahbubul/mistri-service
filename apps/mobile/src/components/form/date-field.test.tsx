import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { DateField } from './date-field';

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const open = jest.mocked(DateTimePickerAndroid.open);

describe('DateField on Android', () => {
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));

  it('shows the date in Bangla and saves the picked day as YYYY-MM-DD', async () => {
    const onChange = jest.fn();
    await render(<DateField label="শুরুর তারিখ" value="2026-12-01" onChange={onChange} />);
    expect(screen.getByText('১ ডিসেম্বর ২০২৬')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'শুরুর তারিখ' }));
    const params = open.mock.calls[0]![0];
    expect(params.value).toEqual(new Date(2026, 11, 1));

    params.onChange?.(
      { type: 'set', nativeEvent: { timestamp: 0, utcOffset: 0 } },
      new Date(2026, 11, 9),
    );
    expect(onChange).toHaveBeenCalledWith('2026-12-09');
  });

  it('keeps the date when the picker is dismissed', async () => {
    const onChange = jest.fn();
    await render(<DateField label="শেষের তারিখ" value="2026-12-31" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'শেষের তারিখ' }));

    open.mock.calls[0]![0].onChange?.({
      type: 'dismissed',
      nativeEvent: { timestamp: 0, utcOffset: 0 },
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
