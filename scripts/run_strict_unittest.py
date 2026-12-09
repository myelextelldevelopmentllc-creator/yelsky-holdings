"""Run unittest discovery and reject every non-passing outcome."""
import argparse
import unittest


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-s", "--start-directory", default="tests")
    parser.add_argument("-p", "--pattern", default="test_*.py")
    args = parser.parse_args(argv)
    suite = unittest.defaultTestLoader.discover(args.start_directory, args.pattern)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    print(
        f"strict unittest: ran={result.testsRun} failures={len(result.failures)} "
        f"errors={len(result.errors)} skipped={len(result.skipped)} "
        f"expected_failures={len(result.expectedFailures)} "
        f"unexpected_successes={len(result.unexpectedSuccesses)}"
    )
    return int(not result.testsRun or not result.wasSuccessful()
               or bool(result.skipped or result.expectedFailures))


if __name__ == "__main__":
    raise SystemExit(main())
