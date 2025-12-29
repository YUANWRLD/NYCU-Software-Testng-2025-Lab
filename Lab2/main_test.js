const test = require('node:test');
const assert = require('node:assert');
const { mock } = require('node:test');
const fs = require('node:fs');
const { Application, MailSystem } = require('./main');

// This block runs after each test, ensuring that all mocks are restored.
// This prevents tests from interfering with each other.
test.afterEach(() => {
    mock.restoreAll();
});

test.describe('MailSystem', () => {
    test('write should generate the correct congratulations message', () => {
        const mailSystem = new MailSystem();
        const name = 'Alice';
        const expectedContext = 'Congrats, Alice!';
        assert.strictEqual(mailSystem.write(name), expectedContext);
    });

    test('send should return true when Math.random is > 0.5 (simulating success)', () => {
        // Mock Math.random to return a value that ensures a "success" outcome.
        mock.method(Math, 'random', () => 0.6);
        const mailSystem = new MailSystem();
        assert.strictEqual(mailSystem.send('Alice', 'Test context'), true);
    });

    test('send should return false when Math.random is <= 0.5 (simulating failure)', () => {
        // Mock Math.random to return a value that ensures a "failure" outcome.
        mock.method(Math, 'random', () => 0.4);
        const mailSystem = new MailSystem();
        assert.strictEqual(mailSystem.send('Alice', 'Test context'), false);
    });
});

test.describe('Application', () => {
    const waitForConstructor = () => new Promise(resolve => setImmediate(resolve));

    test('constructor should correctly load names from the file system', async () => {
        mock.method(fs, 'readFile', (path, options, callback) => {
            callback(null, 'Alice\nBob');
        });

        delete require.cache[require.resolve('./main')];
        const { Application } = require('./main');

        const app = new Application();
        await waitForConstructor();

        assert.deepStrictEqual(app.people, ['Alice', 'Bob']);
        assert.deepStrictEqual(app.selected, []);
    });
    
    test('getNames should parse file data into an array of names', async () => {
        mock.method(fs, 'readFile', (path, options, callback) => {
            callback(null, 'Charlie\nDavid');
        });

        delete require.cache[require.resolve('./main')];
        const { Application } = require('./main');

        const app = new Application();
        const [people, selected] = await app.getNames();

        assert.deepStrictEqual(people, ['Charlie', 'David']);
        assert.deepStrictEqual(selected, []);
    });

    test('getRandomPerson should return a person based on a mocked random value', async () => {
        mock.method(fs, 'readFile', (path, options, callback) => {
            callback(null, 'Alice\nBob\nCharlie');
        });
        
        delete require.cache[require.resolve('./main')];
        const { Application } = require('./main');

        const app = new Application();
        await waitForConstructor();

        mock.method(Math, 'random', () => 0.4);
        
        assert.strictEqual(app.getRandomPerson(), 'Bob');
    });

    test.describe('selectNextPerson', () => {
        let app;
        
        test.beforeEach(async () => {
            mock.method(fs, 'readFile', (path, options, callback) => {
                callback(null, 'Alice\nBob');
            });
            delete require.cache[require.resolve('./main')];
            const { Application } = require('./main');
            app = new Application();
            await waitForConstructor();
        });

        test('should select a person who has not been previously selected', () => {
            mock.method(Math, 'random', () => 0.1);
            const person = app.selectNextPerson();
            assert.strictEqual(person, 'Alice');
        });

        test('should loop until an unselected person is found', () => {
            app.selected = ['Alice'];
            const randomSequence = [0.1, 0.6];
            mock.method(Math, 'random', () => randomSequence.shift());
            const person = app.selectNextPerson();
            assert.strictEqual(person, 'Bob');
        });

        test('should return null if all people have already been selected', () => {
            app.selected = ['Alice', 'Bob'];
            const person = app.selectNextPerson();
            assert.strictEqual(person, null);
        });
    });

    test('notifySelected should use MailSystem to write and send mail for each person', async () => {
        mock.method(fs, 'readFile', (path, options, callback) => {
            callback(null, 'Alice\nBob');
        });
        
        delete require.cache[require.resolve('./main')];
        const { Application } = require('./main');

        const app = new Application();
        await waitForConstructor();
        app.selected = ['Alice', 'Bob'];

        const writeSpy = mock.method(app.mailSystem, 'write', (name) => `Context for ${name}`);
        const sendSpy = mock.method(app.mailSystem, 'send');

        app.notifySelected();

        assert.strictEqual(writeSpy.mock.calls.length, 2);
        assert.strictEqual(sendSpy.mock.calls.length, 2);
        assert.deepStrictEqual(sendSpy.mock.calls[0].arguments, ['Alice', 'Context for Alice']);
        assert.deepStrictEqual(sendSpy.mock.calls[1].arguments, ['Bob', 'Context for Bob']);
        assert.deepStrictEqual(sendSpy.mock.calls[0].arguments, ['Alice', 'Context for Alice']);
        assert.deepStrictEqual(sendSpy.mock.calls[1].arguments, ['Bob', 'Context for Bob']);
    });
});
