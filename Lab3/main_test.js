const { describe, it } = require('node:test');
const assert = require('assert');
const { Calculator } = require('./main');

// Suite of tests for the Calculator class
describe('Calculator', () => {
    const calculator = new Calculator();

    // Tests for the exp() method
    describe('exp()', () => {
        // Parameterized tests for valid inputs (non-error results)
        describe('valid inputs', () => {
            const testCases = [
                { input: 0, expected: 1 },
                { input: 1, expected: Math.exp(1) },
                { input: -5, expected: Math.exp(-5) },
                { input: 10.5, expected: Math.exp(10.5) }
            ];

            testCases.forEach(({ input, expected }) => {
                it(`should return ${expected} for exp(${input})`, () => {
                    assert.strictEqual(calculator.exp(input), expected);
                });
            });
        });

        // Parameterized tests for invalid inputs (error results)
        describe('invalid inputs', () => {
            const errorTestCases = [
                { name: 'Infinity', input: Infinity, error: new Error('unsupported operand type') },
                { name: '-Infinity', input: -Infinity, error: new Error('unsupported operand type') },
                { name: 'NaN', input: NaN, error: new Error('unsupported operand type') },
                { name: 'a string', input: 'string', error: new Error('unsupported operand type') },
                { name: 'null', input: null, error: new Error('unsupported operand type') },
                { name: 'undefined', input: undefined, error: new Error('unsupported operand type') },
                { name: 'a larger positive number (1000)', input: 1000, error: new Error('overflow') }
            ];

            errorTestCases.forEach(({ name, input, error }) => {
                it(`should throw '${error.message}' for ${name}`, () => {
                    assert.throws(() => calculator.exp(input), {name: 'Error', message: error.message});
                });
            });
        });
    });

    // Tests for the log() method
    describe('log()', () => {
        // Parameterized tests for valid inputs (non-error results)
        describe('valid inputs', () => {
            const testCases = [
                { input: 1, expected: 0 },
                { input: Math.E, expected: 1 },
                { input: 100, expected: Math.log(100) },
                { input: 0.5, expected: Math.log(0.5) }
            ];

            testCases.forEach(({ input, expected }) => {
                it(`should return ${expected} for log(${input})`, () => {
                    assert.strictEqual(calculator.log(input), expected);
                });
            });
        });

        // Parameterized tests for invalid inputs (error results)
        describe('invalid inputs', () => {
            const errorTestCases = [
                { name: 'Infinity', input: Infinity, error: new Error('unsupported operand type') },
                { name: '-Infinity', input: -Infinity, error: new Error('unsupported operand type') },
                { name: 'NaN', input: NaN, error: new Error('unsupported operand type') },
                { name: 'a string', input: 'string', error: new Error('unsupported operand type') },
                { name: 'null', input: null, error: new Error('unsupported operand type') },
                { name: 'undefined', input: undefined, error: new Error('unsupported operand type') },
                { name: 'zero (0)', input: 0, error: new Error('math domain error (1)') },
                { name: 'a negative number (-1)', input: -1, error: new Error('math domain error (2)') },
                { name: 'another negative number (-100)', input: -100, error: new Error('math domain error (2)') }
            ];

            errorTestCases.forEach(({ name, input, error }) => {
                it(`should throw '${error.message}' for ${name}`, () => {
                    assert.throws(() => calculator.log(input), {name: 'Error', message: error.message});
                });
            });
        });
    });
});